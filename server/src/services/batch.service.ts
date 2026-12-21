import type { WorkloadInput } from "../schemas/workload.schema.js";
import { findModelPricing } from "../data/pricing.js";
import { calculateWorkloadCost } from "./cost.service.js";

export type BatchResult = {
  workloadId: number;
  provider: string;
  model: string;
  eligibleRequests: number;
  estimatedMonthlySavings: number;
  savingsAvailable: boolean;
  message: string;
};

const round = (value: number) => Number(value.toFixed(8));

/** eligibleSpend lets the optimizer apply batch after other disjoint spend reductions. */
export function calculateBatchSavings(
  workload: WorkloadInput,
  eligibleSpend?: number
): BatchResult {
  const pricing = findModelPricing(workload.provider, workload.model);
  const base = calculateWorkloadCost(workload);
  if (
    !pricing || pricing.deprecated || pricing.batchDiscountPercent === undefined ||
    workload.batchEligibilityPercent <= 0 || base.totalCost === null || workload.requests <= 0
  ) {
    return {
      workloadId: workload.id,
      provider: workload.provider,
      model: workload.model,
      eligibleRequests: 0,
      estimatedMonthlySavings: 0,
      savingsAvailable: false,
      message: "Verified batch pricing, a non-deprecated model, and eligible requests are required.",
    };
  }

  const pricedSpend = Math.max(0, eligibleSpend ?? base.totalCost);
  const discountableSpend = pricedSpend * workload.batchEligibilityPercent / 100;
  const savings = discountableSpend * pricing.batchDiscountPercent / 100;
  return {
    workloadId: workload.id,
    provider: workload.provider,
    model: workload.model,
    eligibleRequests: workload.requests * workload.batchEligibilityPercent / 100,
    estimatedMonthlySavings: round(savings),
    savingsAvailable: savings > 0,
    message: `Estimated ${pricing.batchDiscountPercent}% discount applied to ${workload.batchEligibilityPercent}% of remaining spend. Assumes batch eligibility and discount are available for this workload.`,
  };
}
