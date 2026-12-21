import type { WorkloadInput } from "../schemas/workload.schema.js";
import { findModelPricing } from "../data/pricing.js";

export type CachingResult = {
  workloadId: number;
  provider: string;
  model: string;
  eligibleInputTokens: number;
  normalInputCost: number;
  cacheWriteCost: number;
  cachedInputCost: number;
  estimatedMonthlySavings: number;
  savingsAvailable: boolean;
  message: string;
};

const round = (value: number) => Number(value.toFixed(8));

export function calculateCachingSavings(
  workload: WorkloadInput
): CachingResult {
  const pricing = findModelPricing(workload.provider, workload.model);
  if (
    !pricing || pricing.deprecated ||
    pricing.cachedInputPricePerMillion === undefined ||
    pricing.cacheWritePricePerMillion === undefined ||
    workload.repeatedPrefixPercent <= 0 || workload.requests <= 0
  ) {
    return {
      workloadId: workload.id,
      provider: workload.provider,
      model: workload.model,
      eligibleInputTokens: 0,
      normalInputCost: 0,
      cacheWriteCost: 0,
      cachedInputCost: 0,
      estimatedMonthlySavings: 0,
      savingsAvailable: false,
      message: "Verified cache read/write pricing, non-deprecated model, and eligible traffic are required.",
    };
  }

  const eligibleTokensPerRequest = workload.inputTokens * workload.repeatedPrefixPercent / 100;
  const eligibleInputTokens = workload.requests * eligibleTokensPerRequest;
  const normalInputCost = eligibleInputTokens * pricing.inputPricePerMillion / 1_000_000;
  // Assume the common prefix is written once and then read on each later request.
  const cacheWriteCost = eligibleTokensPerRequest * pricing.cacheWritePricePerMillion / 1_000_000;
  const cachedInputCost = Math.max(0, workload.requests - 1) * eligibleTokensPerRequest * pricing.cachedInputPricePerMillion / 1_000_000;
  const estimatedMonthlySavings = Math.max(0, normalInputCost - cacheWriteCost - cachedInputCost);

  return {
    workloadId: workload.id,
    provider: workload.provider,
    model: workload.model,
    eligibleInputTokens,
    normalInputCost: round(normalInputCost),
    cacheWriteCost: round(cacheWriteCost),
    cachedInputCost: round(cachedInputCost),
    estimatedMonthlySavings: round(estimatedMonthlySavings),
    savingsAvailable: estimatedMonthlySavings > 0,
    message: `Estimate assumes one cache write and persistent prefix hits for subsequent requests (configured write TTL: ${pricing.cacheWriteTtlMinutes} minutes). Actual hit rate and cache lifetime vary by traffic and provider behavior.`,
  };
}
