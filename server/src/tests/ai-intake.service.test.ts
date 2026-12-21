import { describe, expect, it, vi } from "vitest";
import OpenAI from "openai";
import {
  createAIIntakeService,
  AIIntakeError,
  createSimulatedDraft,
  maximumAIIntakeRequestCostUsd,
  outputTokenLimit,
} from "../services/ai-intake.service.js";
import type { AIBudgetTracker, BudgetReservation } from "../services/ai-budget.service.js";
import type { AIIntakeResponse } from "../schemas/ai-intake.schema.js";

const emptyClient = null;
const config = (nodeEnv: "development" | "test" | "production", mockMode = true) => ({ nodeEnv, mockMode, client: emptyClient, budget: null });

const reservation: BudgetReservation = {
  id: "00000000-0000-4000-8000-000000000001",
  reservedUsd: 5,
  limitUsd: 5,
  usedUsd: 0,
  remainingUsd: 0,
  resetAt: "2026-12-21",
};

function fakeBudget() {
  return {
    reserve: vi.fn(async () => reservation),
    settle: vi.fn(async () => undefined),
    release: vi.fn(async () => undefined),
    holdUnknown: vi.fn(async () => undefined),
  } as unknown as AIBudgetTracker;
}

function mockOpenAI(result: unknown) {
  const create = vi.fn().mockResolvedValue(result);
  return { client: { chat: { completions: { create } } } as unknown as OpenAI, create };
}

function response(draft: unknown) {
  return { choices: [{ message: { content: JSON.stringify(draft) } }] };
}

describe("AI intake mock mode", () => {
  it("returns a labelled simulated result without calling OpenAI", async () => {
    const extract = createAIIntakeService(config("test"));
    const result = await extract("OpenAI GPT-4o, 10,000 monthly requests, 1,000 input tokens per request, 500 output tokens per request, coding, balanced, 20% repeated prefix, 50% batch eligible");
    expect(result.simulated).toBe(true);
    expect(result.draft.requests.value).toBe(10000);
  });

  it("rejects mock mode in production", async () => {
    await expect(createAIIntakeService(config("production"))("OpenAI GPT-4o"))
      .rejects.toMatchObject({ code: "AI_MOCK_MODE_FORBIDDEN" });
  });

  it.each([
    "OpenAI GPT-4o",
    "We use OpenAI GPT-4o for 20,000 requests and 800 input tokens per request, with no output count stated.",
    "UnknownVendor model ZX; request and token counts are not available",
    "We do a mix of tasks and are not sure what category applies",
  ])("keeps missing facts unknown for: %s", (description) => {
    const draft = createSimulatedDraft(description);
    if (/OpenAI GPT-4o$|counts are not available|mix of tasks/.test(description)) {
      expect(draft.requests.provenance).toBe("unknown");
    }
    if (!/800 input tokens/.test(description)) {
      expect(draft.inputTokens.provenance).toBe("unknown");
    }
    if (!/500 output tokens/.test(description)) {
      expect(draft.outputTokens.provenance).toBe("unknown");
    }
    if (/UnknownVendor/.test(description)) expect(draft.provider.provenance).toBe("unknown");
    if (/mix of tasks/.test(description)) expect(draft.taskType.provenance).toBe("unknown");
  });

  it("extracts all explicitly stated fields and preserves unknown counts", () => {
    const draft = createSimulatedDraft("OpenAI GPT-4o, 10,000 monthly requests, 1,000 input tokens per request and 500 output tokens per request, coding, balanced, 20% repeated prefix, 50% batch eligible");
    expect(Object.values(draft).filter((field) => field.provenance === "provided")).toHaveLength(9);
    const sparse = createSimulatedDraft("OpenAI GPT-4o");
    expect(sparse.requests.value).toBeNull();
    expect(sparse.requests.provenance).toBe("unknown");
  });
});

describe("real AI intake response validation and provider errors", () => {
  const validDraft: AIIntakeResponse = createSimulatedDraft("OpenAI GPT-4o");

  it("rejects invalid JSON and Zod-invalid responses", async () => {
    const malformed = mockOpenAI({ choices: [{ message: { content: "{" } }] });
    await expect(createAIIntakeService({ nodeEnv: "test", mockMode: false, client: malformed.client, budget: fakeBudget() })("long enough description"))
      .rejects.toMatchObject({ code: "AI_INVALID_JSON" });
    const invalid = mockOpenAI(response({ ...validDraft, requests: { value: -1, provenance: "provided", explanation: "bad" } }));
    await expect(createAIIntakeService({ nodeEnv: "test", mockMode: false, client: invalid.client, budget: fakeBudget() })("long enough description"))
      .rejects.toMatchObject({ code: "AI_INVALID_RESPONSE" });
  });

  it.each([
    [{ status: 401 }, "AI_AUTHENTICATION"],
    [{ status: 403 }, "AI_PERMISSION"],
    [{ status: 429, code: "credit_balance_exhausted" }, "AI_QUOTA_EXHAUSTED"],
    [{ status: 429, code: "rate_limit_exceeded" }, "AI_RATE_LIMIT"],
    [{ name: "APIConnectionTimeoutError" }, "AI_TIMEOUT"],
    [{ name: "APIConnectionError" }, "AI_NETWORK"],
  ])("maps provider failure to %s", async (failure, code) => {
    const create = vi.fn().mockRejectedValue(failure);
    const client = { chat: { completions: { create } } } as unknown as OpenAI;
    await expect(createAIIntakeService({ nodeEnv: "test", mockMode: false, client, budget: fakeBudget() })("long enough description"))
      .rejects.toMatchObject({ code });
  });

  it("reports empty response and missing configuration safely", async () => {
    const client = mockOpenAI({ choices: [] });
    await expect(createAIIntakeService({ nodeEnv: "test", mockMode: false, client: client.client, budget: fakeBudget() })("long enough description"))
      .rejects.toMatchObject({ code: "AI_EMPTY_RESPONSE" });
    await expect(createAIIntakeService({ nodeEnv: "test", mockMode: false, client: null, budget: null })("long enough description"))
      .rejects.toBeInstanceOf(AIIntakeError);
  });

  it("reserves then records actual provider token usage", async () => {
    const budget = fakeBudget();
    const client = mockOpenAI({
      ...response(validDraft),
      usage: { prompt_tokens: 200, completion_tokens: 40 },
    });
    const description = "OpenAI GPT-4o workload details";
    await createAIIntakeService({ nodeEnv: "test", mockMode: false, client: client.client, budget })(description);
    expect(budget.reserve).toHaveBeenCalledWith(maximumAIIntakeRequestCostUsd(description));
    expect(client.create.mock.calls[0]?.[0]).toMatchObject({
      model: "gpt-6-luna",
      reasoning_effort: "none",
      max_completion_tokens: 16_384,
      response_format: { type: "json_object" },
    });
    expect(budget.settle).toHaveBeenCalledWith(reservation, { inputTokens: 200, outputTokens: 40 });
    expect(budget.release).not.toHaveBeenCalled();
  });

  it("derives a bounded reservation from the request token limits and official rates", () => {
    const maximumDescription = "a".repeat(5000);
    expect(maximumAIIntakeRequestCostUsd(maximumDescription)).toBe(0.0087824);
    expect(outputTokenLimit({ ...reservation, reservedUsd: 0.005 }, maximumDescription)).toBeGreaterThan(0);
    expect(outputTokenLimit({ ...reservation, reservedUsd: 5 }, maximumDescription)).toBe(16_384);
  });

  it("accounts conservatively when provider usage is missing", async () => {
    const budget = fakeBudget();
    const client = mockOpenAI(response(validDraft));
    await createAIIntakeService({ nodeEnv: "test", mockMode: false, client: client.client, budget })("OpenAI GPT-4o workload details");
    expect(budget.settle).toHaveBeenCalledWith(reservation, null);
  });

  it("keeps missing counts null and unknown after structured JSON extraction", async () => {
    const draft = createSimulatedDraft("OpenAI GPT-4o");
    const client = mockOpenAI(response(draft));
    const result = await createAIIntakeService({ nodeEnv: "test", mockMode: false, client: client.client, budget: fakeBudget() })("OpenAI GPT-4o");
    for (const field of [result.draft.requests, result.draft.inputTokens, result.draft.outputTokens]) {
      expect(field.value).toBeNull();
      expect(field.provenance).toBe("unknown");
    }
    expect(client.create.mock.calls[0]?.[0]).toMatchObject({ response_format: { type: "json_object" } });
  });

  it.each([
    { value: 42, provenance: "inferred", explanation: "Typical usage" },
    { value: null, provenance: "provided", explanation: "The user stated it" },
    { value: 42, provenance: "unknown", explanation: "Not stated" },
  ])("rejects unsafe request-count provenance: %s", async (requests) => {
    const client = mockOpenAI(response({ ...validDraft, requests }));
    await expect(createAIIntakeService({ nodeEnv: "test", mockMode: false, client: client.client, budget: fakeBudget() })("OpenAI GPT-4o"))
      .rejects.toMatchObject({ code: "AI_INVALID_RESPONSE" });
  });

  it("releases definitive failed requests and holds ambiguous timeouts", async () => {
    const failedBudget = fakeBudget();
    const failed = vi.fn().mockRejectedValue({ status: 401 });
    const failedClient = { chat: { completions: { create: failed } } } as unknown as OpenAI;
    await expect(createAIIntakeService({ nodeEnv: "test", mockMode: false, client: failedClient, budget: failedBudget })("OpenAI GPT-4o workload details"))
      .rejects.toMatchObject({ code: "AI_AUTHENTICATION" });
    expect(failedBudget.release).toHaveBeenCalledOnce();

    const timedOutBudget = fakeBudget();
    const timedOut = vi.fn().mockRejectedValue({ name: "APIConnectionTimeoutError" });
    const timedOutClient = { chat: { completions: { create: timedOut } } } as unknown as OpenAI;
    await expect(createAIIntakeService({ nodeEnv: "test", mockMode: false, client: timedOutClient, budget: timedOutBudget })("OpenAI GPT-4o workload details"))
      .rejects.toMatchObject({ code: "AI_TIMEOUT" });
    expect(timedOutBudget.holdUnknown).toHaveBeenCalledOnce();
    expect(timedOutBudget.settle).not.toHaveBeenCalled();
  });

  it("does not reserve real budget in development mock mode", async () => {
    const budget = fakeBudget();
    const result = await createAIIntakeService({ nodeEnv: "development", mockMode: true, client: null, budget })("OpenAI GPT-4o");
    expect(result.simulated).toBe(true);
    expect(budget.reserve).not.toHaveBeenCalled();
  });
});
