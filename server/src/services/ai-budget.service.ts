import type { SupabaseClient } from "@supabase/supabase-js";
import { env } from "../config/env.js";
import { supabaseAdmin } from "./supabase-admin.js";

export type BudgetReservation = {
  id: string;
  reservedUsd: number;
  limitUsd: number;
  usedUsd: number;
  remainingUsd: number;
  resetAt: string;
};

export type ProviderUsage = { inputTokens: number; outputTokens: number };

export interface AIBudgetTracker {
  reserve(maxRequestCostUsd: number): Promise<BudgetReservation | null>;
  settle(reservation: BudgetReservation, usage: ProviderUsage | null): Promise<void>;
  release(reservation: BudgetReservation): Promise<void>;
  holdUnknown(reservation: BudgetReservation): Promise<void>;
}

export class AIBudgetUnavailableError extends Error {
  constructor() {
    super("AI_BUDGET_UNAVAILABLE");
    this.name = "AIBudgetUnavailableError";
  }
}

type RpcClient = Pick<SupabaseClient, "rpc">;
export const AI_INTAKE_INPUT_PRICE_PER_MILLION = 0.10;
export const AI_INTAKE_OUTPUT_PRICE_PER_MILLION = 0.50;
type RpcRow = {
  allowed: boolean;
  reservation_id: string;
  reserved_usd: number | string;
  limit_usd: number | string;
  used_usd: number | string;
  remaining_usd: number | string;
  reset_at: string;
};

function numberValue(value: number | string) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) throw new AIBudgetUnavailableError();
  return parsed;
}

export function createSupabaseAIBudgetTracker(
  client: RpcClient,
  dailyLimitUsd: number,
  createId: () => string = () => crypto.randomUUID()
): AIBudgetTracker {
  return {
    async reserve(maxRequestCostUsd) {
      if (!Number.isFinite(maxRequestCostUsd) || maxRequestCostUsd <= 0) {
        throw new AIBudgetUnavailableError();
      }
      const id = createId();
      const { data, error } = await client.rpc("reserve_ai_intake_budget", {
        p_reservation_id: id,
        p_daily_limit_usd: dailyLimitUsd,
        p_max_request_cost_usd: maxRequestCostUsd,
      });
      if (error || !Array.isArray(data) || !data[0]) throw new AIBudgetUnavailableError();
      const row = data[0] as RpcRow;
      if (!row.allowed) return null;
      return {
        id,
        reservedUsd: numberValue(row.reserved_usd),
        limitUsd: numberValue(row.limit_usd),
        usedUsd: numberValue(row.used_usd),
        remainingUsd: numberValue(row.remaining_usd),
        resetAt: row.reset_at,
      };
    },
    async settle(reservation, usage) {
      const { error } = await client.rpc("settle_ai_intake_budget", {
        p_reservation_id: reservation.id,
        p_input_tokens: usage?.inputTokens ?? null,
        p_output_tokens: usage?.outputTokens ?? null,
        p_input_price_per_million: AI_INTAKE_INPUT_PRICE_PER_MILLION,
        p_output_price_per_million: AI_INTAKE_OUTPUT_PRICE_PER_MILLION,
        p_usage_available: usage !== null,
      });
      if (error) throw new AIBudgetUnavailableError();
    },
    async release(reservation) {
      const { error } = await client.rpc("release_ai_intake_budget", {
        p_reservation_id: reservation.id,
      });
      if (error) throw new AIBudgetUnavailableError();
    },
    async holdUnknown(reservation) {
      const { error } = await client.rpc("hold_unknown_ai_intake_budget", {
        p_reservation_id: reservation.id,
      });
      if (error) throw new AIBudgetUnavailableError();
    },
  };
}

export const aiBudgetTracker = supabaseAdmin
  ? createSupabaseAIBudgetTracker(supabaseAdmin, env.DAILY_AI_BUDGET_USD)
  : null;
