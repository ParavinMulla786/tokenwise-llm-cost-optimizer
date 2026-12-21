
import { z } from "zod";

const provenanceSchema = z.enum([
  "provided",
  "inferred",
  "unknown",
]);

export const aiIntakeRequestSchema = z.object({
  description: z.string().trim().min(10).max(5000),
});

export const extractedFieldSchema = <T extends z.ZodTypeAny>(valueSchema: T) =>
  z.object({
    value: valueSchema.nullable(),
    provenance: provenanceSchema,
    explanation: z.string().max(300),
  }).superRefine((field, context) => {
    const candidate = field as unknown as { value: z.infer<T> | null; provenance: "provided" | "inferred" | "unknown" };
    if (candidate.value === null && candidate.provenance !== "unknown") {
      context.addIssue({ code: "custom", message: "A null value must have unknown provenance.", path: ["provenance"] });
    }
    if (candidate.value !== null && candidate.provenance === "unknown") {
      context.addIssue({ code: "custom", message: "An unknown value must remain null.", path: ["value"] });
    }
  });

const explicitCountSchema = (max: number) =>
  extractedFieldSchema(z.number().int().min(0).max(max)).refine(
    (field) => field.provenance !== "inferred",
    { message: "Request and token counts must be explicitly provided or unknown." }
  );

export const aiIntakeResponseSchema = z.object({
  provider: extractedFieldSchema(
    z.enum([
      "OpenAI",
      "Anthropic",
      "Gemini",
      "Mistral",
      "DeepSeek",
      "Groq",
      "Together",
    ])
  ),
  model: extractedFieldSchema(z.string().min(1).max(100)),
  requests: explicitCountSchema(1_000_000_000),
  inputTokens: explicitCountSchema(10_000_000),
  outputTokens: explicitCountSchema(10_000_000),
  taskType: extractedFieldSchema(
    z.enum([
      "General",
      "Coding",
      "Customer Support",
      "Summarization",
      "Classification",
      "Reasoning",
    ])
  ),
  qualityRequirement: extractedFieldSchema(
    z.enum(["Cost-optimized", "Balanced", "High-quality"])
  ),
  repeatedPrefixPercent: extractedFieldSchema(
    z.number().min(0).max(100)
  ),
  batchEligibilityPercent: extractedFieldSchema(
    z.number().min(0).max(100)
  ),
});

export const aiIntakeResultSchema = z.object({
  draft: aiIntakeResponseSchema,
  simulated: z.boolean(),
});

export type AIIntakeResponse = z.infer<
  typeof aiIntakeResponseSchema
>;
