import type { WorkloadInput } from "../schemas/workload.schema.js";
import { findModelPricing } from "../data/pricing.js";

export type WorkloadCostResult = {
  workloadId: number;
  provider: string;
  model: string;
  requests: number;
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  inputCost: number | null;
  outputCost: number | null;
  totalCost: number | null;
  pricingAvailable: boolean;
  sourceUrl?: string;
};

function round(value: number): number {
  return Number(value.toFixed(8));
}

export function calculateWorkloadCost(
  workload: WorkloadInput
): WorkloadCostResult {
  const pricing = findModelPricing(workload.provider, workload.model);

  if (!pricing) {
    return {
      workloadId: workload.id,
      provider: workload.provider,
      model: workload.model,
      requests: workload.requests,
      monthlyInputTokens: workload.requests * workload.inputTokens,
      monthlyOutputTokens: workload.requests * workload.outputTokens,
      inputCost: null,
      outputCost: null,
      totalCost: null,
      pricingAvailable: false,
    };
  }

  const totalInputTokens =
    workload.requests * workload.inputTokens;

  const totalOutputTokens =
    workload.requests * workload.outputTokens;

  const inputCost = round(
    (totalInputTokens / 1_000_000) *
      pricing.inputPricePerMillion
  );

  const outputCost = round(
    (totalOutputTokens / 1_000_000) *
      pricing.outputPricePerMillion
  );

  return {
    workloadId: workload.id,
    provider: workload.provider,
    model: workload.model,
    requests: workload.requests,
    monthlyInputTokens: totalInputTokens,
    monthlyOutputTokens: totalOutputTokens,
    inputCost,
    outputCost,
    totalCost: round(inputCost + outputCost),
    pricingAvailable: true,
    sourceUrl: pricing.sourceUrl,
  };
}

export function calculateTotalCost(workloads: WorkloadInput[]) {
  const results = workloads.map(calculateWorkloadCost);

  const pricedResults = results.filter(
    (result): result is WorkloadCostResult & { totalCost: number } =>
      result.pricingAvailable && result.totalCost !== null
  );

  const totalMonthlyCost = round(
    pricedResults.reduce(
      (total, result) => total + result.totalCost,
      0
    )
  );

  return {
    currency: "USD" as const,
    totalMonthlyCost,
    pricingCoverage: {
      priced: pricedResults.length,
      unpriced: results.length - pricedResults.length,
    },
    results,
  };
}
