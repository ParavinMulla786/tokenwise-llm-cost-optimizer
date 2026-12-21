import type { WorkloadInput } from "../schemas/workload.schema.js";


import {
  calculateWorkloadCost,
  calculateTotalCost,
} from "./cost.service.js";

import {
  selectModelForWorkload,
} from "./model-selection.service.js";

import {
  calculateCachingSavings,
} from "./caching.service.js";

import { calculateBatchSavings } from "./batch.service.js";

import {
  calculateCapacitySavings,
} from "./capacity.service.js";

export type OptimizedWorkload = {
  workloadId: number;
  originalModel: string;
  originalProvider: string;
  selectedModel: string;
  selectedProvider: string;
  currentMonthlyCost: number | null;
  selectedMonthlyCost: number | null;
  modelSelectionSavings: number;
  cachingSavings: number;
  batchSavings: number;
  capacitySavings: number;
  finalMonthlyCost: number | null;
  totalSavings: number;
  savingsPercentage: number;
  pricingAvailable: boolean;
  optimizations: {
    modelSelection: string;
    caching: string;
    batch: string;
    routing: string;
    capacity: string;
  };
};

export type OptimizationOptions = {
  capacityOfferEligible?: boolean;
};

function round(value: number): number {
  return Number(value.toFixed(8));
}

export function optimizeWorkload(
  workload: WorkloadInput,
  options: OptimizationOptions = {}
): OptimizedWorkload {
  // 1. Calculate original workload cost.
  const originalCost = calculateWorkloadCost(workload);

  // 2. Check whether a cheaper verified model is available.
  const modelSelection = selectModelForWorkload(workload);

  let selectedWorkload: WorkloadInput = {
    ...workload,
  };

  if (modelSelection.recommendation) {
    selectedWorkload = {
      ...workload,
      provider:
        modelSelection.recommendation.provider as WorkloadInput["provider"],
      model: modelSelection.recommendation.model,
    };
  }

  // 3. Calculate cost using the selected model.
  const selectedCost = calculateWorkloadCost(selectedWorkload);

  if (
    !originalCost.pricingAvailable ||
    !selectedCost.pricingAvailable ||
    originalCost.totalCost === null ||
    selectedCost.totalCost === null
  ) {
    return {
      workloadId: workload.id,
      originalModel: workload.model,
      originalProvider: workload.provider,
      selectedModel: selectedWorkload.model,
      selectedProvider: selectedWorkload.provider,
      currentMonthlyCost: null,
      selectedMonthlyCost: null,
      modelSelectionSavings: 0,
      cachingSavings: 0,
      batchSavings: 0,
      capacitySavings: 0,
      finalMonthlyCost: null,
      totalSavings: 0,
      savingsPercentage: 0,
      pricingAvailable: false,
      optimizations: {
        modelSelection: modelSelection.message,
        caching: "Unavailable because complete pricing is missing.",
        batch: "Unavailable because complete pricing is missing.",
        routing: "No verified routing candidates supplied.",
        capacity: "Not applied.",
      },
    };
  }

  const currentMonthlyCost = originalCost.totalCost;
  const selectedMonthlyCost = selectedCost.totalCost;

  const modelSelectionSavings = Math.max(
    0,
    currentMonthlyCost - selectedMonthlyCost
  );

  // 4. Apply caching to the selected model.
  const cachingResult =
    calculateCachingSavings(selectedWorkload);

  const cachingSavings = cachingResult.savingsAvailable
    ? Math.min(
        cachingResult.estimatedMonthlySavings,
        selectedMonthlyCost
      )
    : 0;

  let remainingCost = Math.max(
    0,
    selectedMonthlyCost - cachingSavings
  );

  // Batch discounts apply to the remaining amount after caching, so the same
  // token spend cannot receive both discounts in this estimate.
  const batchResult = calculateBatchSavings(selectedWorkload, remainingCost);
  const batchSavings = Math.min(batchResult.estimatedMonthlySavings, remainingCost);
  remainingCost = Math.max(0, remainingCost - batchSavings);

  // 6. Apply hypothetical Meterline capacity offer.
  const capacityResult = calculateCapacitySavings(
    remainingCost,
    options.capacityOfferEligible ?? false
  );

  const capacitySavings =
    capacityResult.estimatedMonthlySavings;

  remainingCost = capacityResult.finalEligibleSpend;

  // 7. Calculate total savings against original spend.
  const finalMonthlyCost = round(remainingCost);

  const totalSavings = round(
    Math.max(0, currentMonthlyCost - finalMonthlyCost)
  );

  const savingsPercentage =
    currentMonthlyCost === 0
      ? 0
      : Number(
          ((totalSavings / currentMonthlyCost) * 100).toFixed(2)
        );

  return {
    workloadId: workload.id,
    originalModel: workload.model,
    originalProvider: workload.provider,
    selectedModel: selectedWorkload.model,
    selectedProvider: selectedWorkload.provider,
    currentMonthlyCost,
    selectedMonthlyCost,
    modelSelectionSavings: round(modelSelectionSavings),
    cachingSavings: round(cachingSavings),
    batchSavings: round(batchSavings),
    capacitySavings: round(capacitySavings),
    finalMonthlyCost,
    totalSavings,
    savingsPercentage,
    pricingAvailable: true,
    optimizations: {
      modelSelection: modelSelection.message,
      caching: cachingResult.message,
      batch: batchResult.message,
      routing:
        "Routing not applied because verified routing candidates have not been supplied.",
      capacity: capacityResult.message,
    },
  };
}

export function optimizeWorkloads(
  workloads: WorkloadInput[],
  options: OptimizationOptions = {}
) {
  const currentCost = calculateTotalCost(workloads);

  const results = workloads.map((workload) =>
    optimizeWorkload(workload, options)
  );

  const pricedResults = results.filter(
    (item) => item.pricingAvailable
  );

  const finalMonthlyCost = round(
    pricedResults.reduce(
      (total, item) => total + (item.finalMonthlyCost ?? 0),
      0
    )
  );

  const totalSavings = round(
    pricedResults.reduce(
      (total, item) => total + item.totalSavings,
      0
    )
  );

  const availableCount = pricedResults.length;

  const totalCurrentSpend = pricedResults.reduce(
    (total, item) => total + (item.currentMonthlyCost ?? 0),
    0
  );

  return {
    success: true as const,
    currency: "USD" as const,
    currentCost,
    results,
    summary: {
      totalWorkloads: workloads.length,
      pricedWorkloads: availableCount,
      unpricedWorkloads: results.length - availableCount,
      currentMonthlyCost: currentCost.totalMonthlyCost,
      finalMonthlyCost,
      totalMonthlySavings: totalSavings,
      savingsPercentage:
        totalCurrentSpend === 0
          ? 0
          : Number(
              ((totalSavings / totalCurrentSpend) * 100).toFixed(2)
            ),
    },
  };
}
