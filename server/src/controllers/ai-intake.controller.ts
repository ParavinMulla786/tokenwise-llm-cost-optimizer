import type { Request, Response } from "express";
import {
  aiIntakeRequestSchema,
  type AIIntakeResponse,
} from "../schemas/ai-intake.schema.js";
import {
  AIIntakeError,
  extractWorkload,
} from "../services/ai-intake.service.js";

type IntakeResult = { draft: AIIntakeResponse; simulated: boolean };
type IntakeExtractor = (description: string) => Promise<IntakeResult>;

const safeErrors: Record<string, { status: number; message: string }> = {
  AI_NOT_CONFIGURED: { status: 503, message: "AI intake is unavailable because the server-side OpenAI API key is not configured. Set OPENAI_API_KEY in server/.env and restart the backend, or continue with manual workload entry." },
  AI_MOCK_MODE_FORBIDDEN: { status: 503, message: "Simulated AI extraction is disabled in production. Please enter workload details manually." },
  AI_AUTHENTICATION: { status: 502, message: "AI provider credentials were rejected. Please use manual entry or contact the administrator." },
  AI_PERMISSION: { status: 502, message: "The AI provider denied access to this service. Please use manual entry." },
  AI_QUOTA_EXHAUSTED: { status: 503, message: "The AI provider has no API credits available. Please use manual entry." },
  AI_RATE_LIMIT: { status: 429, message: "The AI provider rate limit was reached. Please wait and retry, or use manual entry." },
  AI_TIMEOUT: { status: 504, message: "AI intake timed out. Please retry or use manual entry." },
  AI_NETWORK: { status: 502, message: "AI intake could not reach the provider. Please retry or use manual entry." },
  AI_EMPTY_RESPONSE: { status: 502, message: "The AI provider returned an empty response. Please retry or use manual entry." },
  AI_INVALID_JSON: { status: 502, message: "The AI provider returned an unreadable response. Please retry or use manual entry." },
  AI_INVALID_RESPONSE: { status: 502, message: "The AI provider returned incomplete or invalid workload details. Please retry or use manual entry." },
  AI_BUDGET_EXHAUSTED: { status: 429, message: "The daily AI budget has been reached. Please try again after the UTC daily reset or use manual entry." },
  AI_BUDGET_UNAVAILABLE: { status: 503, message: "AI budget tracking is temporarily unavailable. AI intake is paused; please enter workload details manually." },
};

export function createAIIntakeHandler(
  extract: IntakeExtractor = extractWorkload
) {
  return async function createAIIntake(req: Request, res: Response) {
    const validation = aiIntakeRequestSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid workload description.",
        errors: validation.error.flatten(),
        manualFallback: true,
      });
    }

    try {
      const result = await extract(validation.data.description);
      return res.status(200).json({
        success: true,
        message: result.simulated
          ? "Development Mock — Simulated AI Extraction. Review every field before continuing."
          : "Workload details extracted. Please review before continuing.",
        draft: result.draft,
        simulated: result.simulated,
        requiresConfirmation: true,
        manualFallback: true,
      });
    } catch (error) {
      const failure = error instanceof AIIntakeError
        ? safeErrors[error.code]
        : undefined;
      return res.status(failure?.status ?? 502).json({
        success: false,
        message: failure?.message ?? "AI intake is temporarily unavailable. Please retry or use manual entry.",
        ...(error instanceof AIIntakeError && error.details
          ? { budget: error.details }
          : {}),
        manualFallback: true,
      });
    }
  };
}

export const createAIIntake = createAIIntakeHandler();
