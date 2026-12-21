import { z } from "zod";

const nonNegativePrice = z.number().finite().min(0);

export const pricingEntrySchema = z.object({
  provider: z.string().trim().min(1),
  model: z.string().trim().min(1),
  inputPricePerMillion: nonNegativePrice,
  outputPricePerMillion: nonNegativePrice,
  cachedInputPricePerMillion: nonNegativePrice.optional(),
  cacheWritePricePerMillion: nonNegativePrice.optional(),
  cacheWriteTtlMinutes: z.number().finite().positive().optional(),
  batchDiscountPercent: z.number().finite().min(0).max(100).optional(),
  batchSourceUrl: z.string().url().optional(),
  deprecated: z.boolean().optional(),
  currency: z.literal("USD"),
  pricingVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  verifiedAt: z.string().date(),
  sourceUrl: z.string().url(),
}).refine(
  (entry) => entry.batchDiscountPercent === undefined || entry.batchSourceUrl !== undefined,
  { message: "A batch discount requires a source URL.", path: ["batchSourceUrl"] }
);

export type ModelPricing = z.infer<typeof pricingEntrySchema>;

export const PRICING_VERSION = "2026-12-20";

// Public list prices, verified against the linked provider pages on the date above.
export const pricingCatalog: ModelPricing[] = pricingEntrySchema.array().parse([
  {
    provider: "OpenAI",
    model: "GPT-4o",
    inputPricePerMillion: 2.5,
    outputPricePerMillion: 10,
    cachedInputPricePerMillion: 1.25,
    batchDiscountPercent: 50,
    batchSourceUrl: "https://developers.openai.com/api/docs/guides/batch",
    deprecated: true,
    currency: "USD",
    pricingVersion: PRICING_VERSION,
    verifiedAt: "2026-12-20",
    sourceUrl: "https://developers.openai.com/api/docs/models/gpt-4o",
  },
  {
    provider: "Anthropic",
    model: "Claude Sonnet 5.5",
    inputPricePerMillion: 2,
    outputPricePerMillion: 10,
    cachedInputPricePerMillion: 0.1,
    cacheWritePricePerMillion: 2.5,
    cacheWriteTtlMinutes: 5,
    batchDiscountPercent: 50,
    batchSourceUrl: "https://www.anthropic.com/claude/sonnet",
    currency: "USD",
    pricingVersion: PRICING_VERSION,
    verifiedAt: "2026-12-20",
    sourceUrl: "https://www.anthropic.com/claude-sonnet-5-5",
  },
  {
    provider: "Mistral",
    model: "Mistral Small 4",
    inputPricePerMillion: 0.15,
    outputPricePerMillion: 0.6,
    batchDiscountPercent: 50,
    batchSourceUrl: "https://docs.mistral.ai/resources/faq",
    currency: "USD",
    pricingVersion: PRICING_VERSION,
    verifiedAt: "2026-12-20",
    sourceUrl: "https://docs.mistral.ai/inference/pricing",
  },
]);

export function findModelPricing(provider: string, model: string) {
  return pricingCatalog.find(
    (entry) => entry.provider === provider && entry.model === model
  ) ?? null;
}
