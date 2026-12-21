import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  AIBudgetUnavailableError,
  createSupabaseAIBudgetTracker,
} from "../services/ai-budget.service.js";

type ReservationRow = {
  id: string;
  amount: number;
  status: "reserved" | "completed" | "usage_unavailable" | "unknown" | "released";
};

function fakeRpc(options: { initialAccounted?: number; unavailable?: boolean; failRpcName?: string } = {}) {
  let day = "2026-12-20";
  const daily = new Map<string, { limit: number; reserved: number; accounted: number }>();
  const reservations = new Map<string, ReservationRow>();
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const client = {
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push({ name, args });
      if (options.unavailable) return { data: null, error: { message: "database unavailable" } };
      if (name === "reserve_ai_intake_budget") {
        const limit = Number(args.p_daily_limit_usd);
        const requestCap = Number(args.p_max_request_cost_usd);
        const current = daily.get(day) ?? { limit, reserved: 0, accounted: options.initialAccounted ?? 0 };
        current.limit = limit;
        daily.set(day, current);
        const available = current.limit - current.reserved - current.accounted;
        const allowed = available >= requestCap;
        const id = String(args.p_reservation_id);
        let amount = 0;
        if (allowed && !reservations.has(id)) {
          amount = requestCap;
          current.reserved += amount;
          reservations.set(id, { id, amount, status: "reserved" });
        }
        return { data: [{ allowed: allowed && amount > 0, reservation_id: id, reserved_usd: amount, limit_usd: limit, used_usd: current.accounted, remaining_usd: Math.max(0, limit - current.accounted - current.reserved), reset_at: `${day}T00:00:00Z` }], error: null };
      }
      if (options.failRpcName === name) return { data: null, error: { message: "simulated RPC failure" } };
      const id = String(args.p_reservation_id);
      const reservation = reservations.get(id);
      if (reservation?.status === "reserved") {
        const current = daily.get(day)!;
        if (name === "release_ai_intake_budget") {
          current.reserved -= reservation.amount;
          reservation.status = "released";
        } else if (name === "settle_ai_intake_budget") {
          const hasUsage = args.p_usage_available === true;
          const actual = hasUsage
            ? (Number(args.p_input_tokens) * 0.10 + Number(args.p_output_tokens) * 0.50) / 1_000_000
            : reservation.amount;
          current.reserved -= reservation.amount;
          current.accounted += actual;
          reservation.status = hasUsage ? "completed" : "usage_unavailable";
        } else if (name === "hold_unknown_ai_intake_budget") {
          current.reserved -= reservation.amount;
          current.accounted += reservation.amount;
          reservation.status = "unknown";
        }
      }
      return { data: null, error: null };
    },
  };
  return { client, calls, daily, reservations, setDay: (nextDay: string) => { day = nextDay; }, failRpc: (name?: string) => { options.failRpcName = name; } };
}

describe("persistent daily AI budget tracker", () => {
  it("reserves under the configured limit and denies at or beyond the limit", async () => {
    const under = fakeRpc({ initialAccounted: 1 });
    const tracker = createSupabaseAIBudgetTracker(under.client as never, 5, () => "under-id");
    expect((await tracker.reserve(2))?.reservedUsd).toBe(2);

    for (const accounted of [5, 6]) {
      const state = fakeRpc({ initialAccounted: accounted });
      const exactOrOver = createSupabaseAIBudgetTracker(state.client as never, 5, () => `id-${accounted}`);
      await expect(exactOrOver.reserve(1)).resolves.toBeNull();
    }
  });

  it("allows multiple bounded concurrent reservations and rejects one that no longer fits", async () => {
    const state = fakeRpc();
    let sequence = 0;
    const tracker = createSupabaseAIBudgetTracker(state.client as never, 5, () => `concurrent-${++sequence}`);
    const results = await Promise.all([tracker.reserve(2), tracker.reserve(2)]);
    expect(results.filter(Boolean)).toHaveLength(2);
    expect(state.daily.get("2026-12-20")?.reserved).toBe(4);
    await expect(tracker.reserve(2)).resolves.toBeNull();
    expect(state.daily.get("2026-12-20")?.reserved).toBe(4);
  });

  it("releases failed calls and prevents duplicate settlements", async () => {
    const state = fakeRpc();
    const tracker = createSupabaseAIBudgetTracker(state.client as never, 5, () => "stable-id");
    const reservation = await tracker.reserve(2);
    expect(reservation).not.toBeNull();
    await tracker.release(reservation!);
    await tracker.release(reservation!);
    expect(state.daily.get("2026-12-20")?.reserved).toBe(0);
    expect(state.reservations.get("stable-id")?.status).toBe("released");

    const successful = fakeRpc();
    const successTracker = createSupabaseAIBudgetTracker(successful.client as never, 5, () => "once-id");
    const successReservation = await successTracker.reserve(2);
    await successTracker.settle(successReservation!, { inputTokens: 1000, outputTokens: 500 });
    await successTracker.settle(successReservation!, { inputTokens: 1000, outputTokens: 500 });
    expect(successful.daily.get("2026-12-20")?.accounted).toBeCloseTo(0.00035);
    expect(successful.daily.get("2026-12-20")?.reserved).toBe(0);
  });

  it("accounts the full reservation conservatively when usage is missing or ambiguous", async () => {
    const state = fakeRpc();
    const tracker = createSupabaseAIBudgetTracker(state.client as never, 3, () => "unknown-id");
    const reservation = await tracker.reserve(3);
    await tracker.settle(reservation!, null);
    expect(state.daily.get("2026-12-20")?.accounted).toBe(3);
    expect(state.reservations.get("unknown-id")?.status).toBe("usage_unavailable");
  });

  it("fails closed when Supabase is unavailable", async () => {
    const state = fakeRpc({ unavailable: true });
    const tracker = createSupabaseAIBudgetTracker(state.client as never, 5);
    await expect(tracker.reserve(1)).rejects.toBeInstanceOf(AIBudgetUnavailableError);
  });

  it("uses a new UTC day bucket and accepts different configured limits", async () => {
    const state = fakeRpc();
    const tracker = createSupabaseAIBudgetTracker(state.client as never, 2.5, () => "day-one");
    expect((await tracker.reserve(1))?.limitUsd).toBe(2.5);
    state.setDay("2026-12-21");
    const nextDayTracker = createSupabaseAIBudgetTracker(state.client as never, 7, () => "day-two");
    expect((await nextDayTracker.reserve(1))?.limitUsd).toBe(7);
    expect(state.daily.get("2026-12-21")?.reserved).toBe(1);
  });

  it("accounts actual over-reservation cost and blocks later requests if the limit is exceeded", async () => {
    const state = fakeRpc();
    const tracker = createSupabaseAIBudgetTracker(state.client as never, 5, () => "overage-id");
    const reservation = await tracker.reserve(1);
    await tracker.settle(reservation!, { inputTokens: 0, outputTokens: 10_000_000 });
    expect(state.daily.get("2026-12-20")?.accounted).toBe(5);
    await expect(tracker.reserve(0.01)).resolves.toBeNull();
  });

  it("keeps a reservation held when settlement fails, then finalizes it once on retry", async () => {
    const state = fakeRpc();
    state.failRpc("settle_ai_intake_budget");
    const tracker = createSupabaseAIBudgetTracker(state.client as never, 5, () => "retry-id");
    const reservation = await tracker.reserve(2);
    await expect(tracker.settle(reservation!, { inputTokens: 100, outputTokens: 50 }))
      .rejects.toBeInstanceOf(AIBudgetUnavailableError);
    expect(state.daily.get("2026-12-20")?.reserved).toBe(2);
    state.failRpc();
    await tracker.settle(reservation!, { inputTokens: 100, outputTokens: 50 });
    await tracker.settle(reservation!, { inputTokens: 100, outputTokens: 50 });
    expect(state.daily.get("2026-12-20")?.reserved).toBe(0);
    expect(state.daily.get("2026-12-20")?.accounted).toBeCloseTo(0.000035);
  });

  it("keeps UTC locking, bounded reservation, and idempotent SQL status guards", () => {
    const sql = readFileSync(resolve(process.cwd(), "../supabase/migrations/202612200002_bounded_ai_budget_reservations.sql"), "utf8");
    expect(sql).toContain("(now() at time zone 'UTC')::date");
    expect(sql).toContain("where b.usage_date = v_day for update");
    expect(sql).toContain("v_available < v_request_cap");
    expect(sql).toContain("v_request_cap := ceil(p_max_request_cost_usd * 100000000) / 100000000");
    const initialMigration = readFileSync(resolve(process.cwd(), "../supabase/migrations/202612200001_ai_intake_budget.sql"), "utf8");
    expect(initialMigration).toContain("if v_reservation.status <> 'reserved' then return; end if;");
    expect(initialMigration).toContain("accounted_usd = accounted_usd + v_accounted");
  });
});
