import OpenAI from "openai";
import { env } from "../config/env.js";
import {
  AIBudgetUnavailableError,
  AI_INTAKE_INPUT_PRICE_PER_MILLION,
  AI_INTAKE_OUTPUT_PRICE_PER_MILLION,
  aiBudgetTracker,
  type AIBudgetTracker,
  type BudgetReservation,
} from "./ai-budget.service.js";
import {
  aiIntakeResponseSchema,
  type AIIntakeResponse,
} from "../schemas/ai-intake.schema.js";

export type AIIntakeFailureCode =
  | "AI_NOT_CONFIGURED"
  | "AI_MOCK_MODE_FORBIDDEN"
  | "AI_AUTHENTICATION"
  | "AI_PERMISSION"
  | "AI_QUOTA_EXHAUSTED"
  | "AI_RATE_LIMIT"
  | "AI_TIMEOUT"
  | "AI_NETWORK"
  | "AI_EMPTY_RESPONSE"
  | "AI_INVALID_JSON"
  | "AI_INVALID_RESPONSE"
  | "AI_BUDGET_EXHAUSTED"
  | "AI_BUDGET_UNAVAILABLE";

export class AIIntakeError extends Error {
  constructor(
    readonly code: AIIntakeFailureCode,
    readonly details?: { limitUsd: number; remainingUsd: number; resetAt: string }
  ) {
    super(code);
    this.name = "AIIntakeError";
  }
}

type OpenAIClient = Pick<OpenAI, "chat">;
type ServiceConfig = {
  nodeEnv: "development" | "production" | "test";
  mockMode: boolean;
  client: OpenAIClient | null;
  budget: AIBudgetTracker | null;
};

const apiKey = env.OPENAI_API_KEY?.trim();
const openai = apiKey
  ? new OpenAI({ apiKey, timeout: 20_000, maxRetries: 0 })
  : null;

function unknownField<T>(explanation: string) {
  return { value: null as T | null, provenance: "unknown" as const, explanation };
}

function providedField<T>(value: T, explanation: string) {
  return { value, provenance: "provided" as const, explanation };
}

/** Deterministic parser for development/test only; it only fills values stated in text. */
export function createSimulatedDraft(description: string): AIIntakeResponse {
  const text = description.trim();
  const lower = text.toLowerCase();
  const field = (value: number | null, name: string) => value === null
    ? unknownField<number>(`Not stated in the description; enter ${name} manually.`)
    : providedField(value, `Read from the description: ${String(value)}.`);

  const providerMatch = /\b(openai|anthropic|gemini|mistral|deepseek|groq|together)\b/i.exec(text);
  const provider = providerMatch
    ? (providerMatch[1][0].toUpperCase() + providerMatch[1].slice(1).toLowerCase())
    : null;
  const normalizedProvider = provider === "Openai" ? "OpenAI" : provider;
  const modelMatch = /\b(GPT[-\w.]+|Claude(?:\s+[\w.-]+){0,3}|Gemini(?:\s+[\w.-]+){0,3}|Mistral(?:\s+[\w.-]+){0,3}|DeepSeek(?:\s+[\w.-]+){0,3})\b/i.exec(text);
  const number = (pattern: RegExp) => {
    const match = pattern.exec(text);
    return match ? Number(match[1].replace(/,/g, "")) : null;
  };
  const requests = number(/([\d,]+)\s*(?:monthly\s+)?(?:requests|calls)\b/i);
  const inputTokens = number(/([\d,]+)\s*(?:input\s+)?tokens?\s*(?:per\s+request|\/\s*request)\b/i);
  const outputTokens = number(/([\d,]+)\s*(?:output\s+)?tokens?\s*(?:per\s+request|\/\s*request)\b/i);
  const task = lower.includes("coding") ? "Coding"
    : lower.includes("customer support") ? "Customer Support"
      : lower.includes("summariz") ? "Summarization"
        : lower.includes("classif") ? "Classification"
          : lower.includes("reasoning") ? "Reasoning" : null;
  const quality = lower.includes("cost-optimized") ? "Cost-optimized"
    : lower.includes("high-quality") ? "High-quality"
      : lower.includes("balanced") ? "Balanced" : null;
  const repeated = number(/([\d.]+)\s*%\s*(?:repeated\s+prefix|prefix\s+repetition)/i);
  const batch = number(/([\d.]+)\s*%\s*(?:batch(?:-eligible|\s+eligible)?|eligible\s+for\s+batch)/i);

  return {
    provider: normalizedProvider ? providedField(normalizedProvider as "OpenAI" | "Anthropic" | "Gemini" | "Mistral" | "DeepSeek" | "Groq" | "Together", `Provider named in description: ${normalizedProvider}.`) : unknownField("No supported provider was identified; enter it manually."),
    model: modelMatch ? providedField(modelMatch[1], `Model named in description: ${modelMatch[1]}.`) : unknownField("No model was identified; enter it manually."),
    requests: field(requests, "monthly requests"),
    inputTokens: field(inputTokens, "input tokens per request"),
    outputTokens: field(outputTokens, "output tokens per request"),
    taskType: task ? providedField(task, `Task explicitly described as ${task}.`) : unknownField("Task type is ambiguous or missing; choose it manually."),
    qualityRequirement: quality ? providedField(quality, `Quality requirement stated as ${quality}.`) : unknownField("Quality requirement was not stated; choose it manually."),
    repeatedPrefixPercent: field(repeated, "repeated prefix percentage"),
    batchEligibilityPercent: field(batch, "batch eligibility percentage"),
  };
}

function classifyProviderError(error: unknown): AIIntakeError {
  const candidate = error as { status?: number; code?: string; name?: string };
  if (candidate?.status === 401) return new AIIntakeError("AI_AUTHENTICATION");
  if (candidate?.status === 403) return new AIIntakeError("AI_PERMISSION");
  if (candidate?.status === 429) {
    return new AIIntakeError(candidate.code === "credit_balance_exhausted" ? "AI_QUOTA_EXHAUSTED" : "AI_RATE_LIMIT");
  }
  if (candidate?.name === "APIConnectionTimeoutError" || candidate?.name === "TimeoutError") return new AIIntakeError("AI_TIMEOUT");
  if (candidate?.name === "APIConnectionError" || candidate?.name === "TypeError") return new AIIntakeError("AI_NETWORK");
  return new AIIntakeError("AI_NETWORK");
}

const AI_INTAKE_SYSTEM_PROMPT = "Extract AI workload information from the user description as JSON. Return fields provider, model, requests, inputTokens, outputTokens, taskType, qualityRequirement, repeatedPrefixPercent, batchEligibilityPercent. Each field has value, provenance (provided, inferred, unknown), and explanation. Never invent missing values. For requests, inputTokens, and outputTokens, return a number only when the description explicitly states that count; use provided provenance in that case. Never infer, derive, estimate, or fill in request or token counts. Otherwise return null with unknown provenance. Any null field must have unknown provenance, and unknown provenance must have a null value. Use only the enum values in the response schema. Do not calculate costs or recommend models.";
const AI_INPUT_PRICE_PER_MILLION = AI_INTAKE_INPUT_PRICE_PER_MILLION;
const AI_OUTPUT_PRICE_PER_MILLION = AI_INTAKE_OUTPUT_PRICE_PER_MILLION;
const AI_INTAKE_MODEL = "gpt-6-luna";
const AI_MAX_OUTPUT_TOKENS = 16_384;

function nextUtcMidnight() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();
}

function conservativeInputTokenBound(description: string) {
  const encoder = new TextEncoder();
  return encoder.encode(AI_INTAKE_SYSTEM_PROMPT).length +
    encoder.encode(description).length + 128;
}

export function maximumAIIntakeRequestCostUsd(description: string) {
  const inputUpperCost = conservativeInputTokenBound(description) * AI_INPUT_PRICE_PER_MILLION / 1_000_000;
  const outputUpperCost = AI_MAX_OUTPUT_TOKENS * AI_OUTPUT_PRICE_PER_MILLION / 1_000_000;
  // Round upward to the database's eight-decimal USD precision.
  return Math.ceil((inputUpperCost + outputUpperCost) * 100_000_000) / 100_000_000;
}

export function outputTokenLimit(reservation: BudgetReservation, description: string) {
  const inputUpperCost = conservativeInputTokenBound(description) * AI_INPUT_PRICE_PER_MILLION / 1_000_000;
  const availableForOutput = reservation.reservedUsd - inputUpperCost;
  return Math.min(AI_MAX_OUTPUT_TOKENS, Math.floor(availableForOutput * 1_000_000 / AI_OUTPUT_PRICE_PER_MILLION));
}

export function createAIIntakeService(config: ServiceConfig) {
  return async (description: string): Promise<{ draft: AIIntakeResponse; simulated: boolean }> => {
    if (config.mockMode) {
      if (config.nodeEnv === "production") throw new AIIntakeError("AI_MOCK_MODE_FORBIDDEN");
      return { draft: createSimulatedDraft(description), simulated: true };
    }
    if (!config.client) throw new AIIntakeError("AI_NOT_CONFIGURED");
    if (!config.budget) throw new AIIntakeError("AI_BUDGET_UNAVAILABLE");

    let reservation: BudgetReservation | null;
    try {
      reservation = await config.budget.reserve(maximumAIIntakeRequestCostUsd(description));
    } catch (error) {
      if (error instanceof AIBudgetUnavailableError) throw new AIIntakeError("AI_BUDGET_UNAVAILABLE");
      throw new AIIntakeError("AI_BUDGET_UNAVAILABLE");
    }
    if (!reservation) {
      throw new AIIntakeError("AI_BUDGET_EXHAUSTED", {
        limitUsd: env.DAILY_AI_BUDGET_USD,
        remainingUsd: 0,
        resetAt: nextUtcMidnight(),
      });
    }

    const maxTokens = outputTokenLimit(reservation, description);
    if (maxTokens < 1) {
      await config.budget.release(reservation);
      throw new AIIntakeError("AI_BUDGET_EXHAUSTED", {
        limitUsd: reservation.limitUsd,
        remainingUsd: 0,
        resetAt: reservation.resetAt,
      });
    }

    let content: string | null | undefined;
    try {
      const completion = await config.client.chat.completions.create({
        model: AI_INTAKE_MODEL,
        reasoning_effort: "none",
        max_completion_tokens: maxTokens,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: AI_INTAKE_SYSTEM_PROMPT },
          { role: "user", content: description },
        ],
      });
      content = completion.choices[0]?.message?.content;
      const usage = completion.usage?.prompt_tokens !== undefined && completion.usage.completion_tokens !== undefined
        ? { inputTokens: completion.usage.prompt_tokens, outputTokens: completion.usage.completion_tokens }
        : null;
      await config.budget.settle(reservation, usage);
    } catch (error) {
      if (error instanceof AIBudgetUnavailableError) throw new AIIntakeError("AI_BUDGET_UNAVAILABLE");
      const providerError = classifyProviderError(error);
      try {
        if (providerError.code === "AI_TIMEOUT" || providerError.code === "AI_NETWORK") {
          await config.budget.holdUnknown(reservation);
        } else {
          await config.budget.release(reservation);
        }
      } catch {
        throw new AIIntakeError("AI_BUDGET_UNAVAILABLE");
      }
      throw providerError;
    }

    if (!content?.trim()) throw new AIIntakeError("AI_EMPTY_RESPONSE");
    let parsed: unknown;
    try { parsed = JSON.parse(content); } catch { throw new AIIntakeError("AI_INVALID_JSON"); }
    const validation = aiIntakeResponseSchema.safeParse(parsed);
    if (!validation.success) throw new AIIntakeError("AI_INVALID_RESPONSE");
    return { draft: validation.data, simulated: false };
  };
}

const extract = createAIIntakeService({
  nodeEnv: env.NODE_ENV,
  mockMode: env.AI_INTAKE_MOCK_MODE,
  client: openai,
  budget: aiBudgetTracker,
});
export async function extractWorkload(description: string) { return extract(description); }
