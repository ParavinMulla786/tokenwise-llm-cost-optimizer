import { z } from "zod";
import { workloadsRequestSchema } from "./workload.schema.js";

export const submitReportSchema = z.object({
  email: z.string().trim().max(254).email().transform((value) => value.toLowerCase()),
  name: z.string().trim().max(120).optional(),
  company: z.string().trim().max(160).optional(),
  role: z.enum([
    "Founder / Executive",
    "Engineering",
    "Finance",
    "Operations",
    "Product",
    "Other",
  ]).optional(),
  monthlySpendRange: z.enum([
    "Under $1k",
    "$1k-$10k",
    "$10k-$50k",
    "$50k-$250k",
    "$250k+",
  ]).optional(),
  website: z.literal("").optional(),
  consent: z.literal(true, { error: "Consent is required to email this report." }),
  ...workloadsRequestSchema.shape,
});

export const reportIdSchema = z.string().uuid();

export const publicReportSummarySchema = z.object({
  currency: z.literal("USD"),
  totalWorkloads: z.number().int().nonnegative(),
  pricedWorkloads: z.number().int().nonnegative(),
  unpricedWorkloads: z.number().int().nonnegative(),
  pricingAvailableForAll: z.boolean(),
  pricedWorkloadCurrentMonthlyCostUsd: z.number().finite().nonnegative(),
  estimatedOptimizedMonthlyCostUsd: z.number().finite().nonnegative().nullable(),
  estimatedMonthlySavingsUsd: z.number().finite().nonnegative().nullable(),
  estimatedSavingsPercent: z.number().finite().nonnegative().nullable(),
});

export type SubmitReportInput = z.infer<typeof submitReportSchema>;
export type PublicReportSummary = z.infer<typeof publicReportSummarySchema>;

