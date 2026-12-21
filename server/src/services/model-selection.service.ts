
import type { WorkloadInput } from "../schemas/workload.schema.js";
import { pricingCatalog } from "../data/pricing.js";
import {
  modelCapabilities,
  type ModelCapability,
  type ModelQualityTier,
} from "../data/model-capabilities.js";

export type ModelRecommendation = {
  provider: string;
  model: string;
  estimatedMonthlyCost: number;
  estimatedMonthlySavings: number;
  savingsPercentage: number;
  qualityTier: ModelQualityTier;
  reason: string;
  capabilitySource: string;
  pricingSource: string;
};

export type ModelSelectionResult = {
  workloadId: number;
  currentModel: string;
  currentProvider: string;
  currentMonthlyCost: number | null;
  recommendation: ModelRecommendation | null;
  status:
    | "recommendation-available"
    | "no-cheaper-model"
    | "current-pricing-unavailable"
    | "no-verified-candidates";
  message: string;
};

const qualityRank: Record<ModelQualityTier, number> = {
  "Cost-optimized": 1,
  Balanced: 2,
  "High-quality": 3,
};


function calculateMonthlyCost(
  workload: WorkloadInput,
  provider: string,
  model: string,
  allowDeprecated = false
): number | null {
  const pricing = pricingCatalog.find(
    (item) =>
      item.provider === provider &&
      item.model === model &&
      (allowDeprecated || !item.deprecated)
  );

  if (!pricing) {
    return null;
  }

  const inputCost =
    (workload.requests *
      workload.inputTokens *
      pricing.inputPricePerMillion) /
    1_000_000;

  const outputCost =
    (workload.requests *
      workload.outputTokens *
      pricing.outputPricePerMillion) /
    1_000_000;

  return Number((inputCost + outputCost).toFixed(8));
}


function isQualitySuitable(
  candidateTier: ModelQualityTier,
  requiredTier: ModelQualityTier
): boolean {
  return qualityRank[candidateTier] >= qualityRank[requiredTier];
}

function getEligibleCandidates(
  workload: WorkloadInput,
  capabilities: ModelCapability[]
): ModelCapability[] {
  return capabilities.filter((candidate) => {
    const capabilityEvidenceValid =
      candidate.sourceUrl.length > 0 &&
      URL.canParse(candidate.sourceUrl) &&
      candidate.supportedTasks.length > 0;
    const hasPricing = pricingCatalog.some(
      (item) =>
        item.provider === candidate.provider &&
        item.model === candidate.model &&
        !item.deprecated
    );

    const supportsTask = candidate.supportedTasks.includes(
      workload.taskType
    );

    const meetsQuality = isQualitySuitable(
      candidate.qualityTier,
      workload.qualityRequirement
    );

    const isDifferentModel =
      candidate.provider !== workload.provider ||
      candidate.model !== workload.model;

    return (
      candidate.recommendedForSelection &&
      capabilityEvidenceValid &&
      hasPricing &&
      supportsTask &&
      meetsQuality &&
      isDifferentModel
    );
  });
}

export function selectModelForWorkload(
  workload: WorkloadInput,
  capabilities: ModelCapability[] = modelCapabilities
): ModelSelectionResult {
  const currentMonthlyCost = calculateMonthlyCost(
  workload,
  workload.provider,
  workload.model,
  true
);

  if (currentMonthlyCost === null) {
    return {
      workloadId: workload.id,
      currentModel: workload.model,
      currentProvider: workload.provider,
      currentMonthlyCost: null,
      recommendation: null,
      status: "current-pricing-unavailable",
      message:
        "Current model pricing is unavailable. A reliable cost comparison cannot be performed.",
    };
  }

  const candidates = getEligibleCandidates(
    workload,
    capabilities
  );

  if (candidates.length === 0) {
    return {
      workloadId: workload.id,
      currentModel: workload.model,
      currentProvider: workload.provider,
      currentMonthlyCost,
      recommendation: null,
      status: "no-verified-candidates",
      message:
        "No verified alternative models meet the task and quality requirements.",
    };
  }

  const recommendations = candidates
    .map((candidate) => {
      const candidateCost = calculateMonthlyCost(
        workload,
        candidate.provider,
        candidate.model
      );

      if (
        candidateCost === null ||
        candidateCost >= currentMonthlyCost
      ) {
        return null;
      }

      const savings =
        currentMonthlyCost - candidateCost;

      return {
        provider: candidate.provider,
        model: candidate.model,
        estimatedMonthlyCost: candidateCost,
        estimatedMonthlySavings: Number(savings.toFixed(8)),
        savingsPercentage:
          currentMonthlyCost === 0
            ? 0
            : Number(
                ((savings / currentMonthlyCost) * 100).toFixed(2)
              ),
        qualityTier: candidate.qualityTier,
        reason:
          `Supports ${workload.taskType}, meets the ` +
          `${workload.qualityRequirement} quality requirement, ` +
          "and has a lower estimated monthly cost.",
        capabilitySource: candidate.sourceUrl,
        pricingSource:
          pricingCatalog.find(
            (item) =>
              item.provider === candidate.provider &&
              item.model === candidate.model
          )!.sourceUrl,
      };
    })
    .filter(
      (item): item is NonNullable<typeof item> => item !== null
    )
    .sort(
      (a, b) =>
        a.estimatedMonthlyCost - b.estimatedMonthlyCost
    );

  const bestRecommendation = recommendations[0] ?? null;

  if (!bestRecommendation) {
    return {
      workloadId: workload.id,
      currentModel: workload.model,
      currentProvider: workload.provider,
      currentMonthlyCost,
      recommendation: null,
      status: "no-cheaper-model",
      message:
        "Verified alternatives exist, but none are cheaper than the current model.",
    };
  }

  return {
    workloadId: workload.id,
    currentModel: workload.model,
    currentProvider: workload.provider,
    currentMonthlyCost,
    recommendation: bestRecommendation,
    status: "recommendation-available",
    message: "A lower-cost model meets the workload requirements.",
  };
}
