
import { z } from "zod";

export const workloadSchema = z.object({
  // Unique workload ID
  id: z.number().int().positive(),

  // Supported AI providers
  provider: z.enum([
    "OpenAI",
    "Anthropic",
    "Gemini",
    "Mistral",
    "DeepSeek",
    "Groq",
    "Together",
  ]),

  // AI model name
  model: z.string().min(1).max(100),

  // Monthly usage details
  requests: z.number().int().min(0).max(1_000_000_000),
  inputTokens: z.number().int().min(0).max(10_000_000),
  outputTokens: z.number().int().min(0).max(10_000_000),

  // Workload category
  taskType: z.enum([
    "General",
    "Coding",
    "Customer Support",
    "Summarization",
    "Classification",
    "Reasoning",
  ]),

  // Required output quality
  qualityRequirement: z.enum([
    "Cost-optimized",
    "Balanced",
    "High-quality",
  ]).default("Balanced"),

  // Percentage of input tokens eligible for prompt caching
  repeatedPrefixPercent: z.number().min(0).max(100).default(0),

  // Percentage of requests eligible for batch processing
  batchEligibilityPercent: z.number().min(0).max(100).default(0),
});

// Request validation for multiple workloads
export const workloadsRequestSchema = z.object({
  workloads: z.array(workloadSchema).min(1).max(20),
});

// TypeScript type inferred from the Zod schema
export type WorkloadInput = z.infer<typeof workloadSchema>;
