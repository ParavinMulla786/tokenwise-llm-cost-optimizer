
import { describe, it, expect } from "vitest";
import {
  selectModelForWorkload,
} from "../services/model-selection.service.js";
import type { WorkloadInput } from "../schemas/workload.schema.js";
import type { ModelCapability } from "../data/model-capabilities.js";

const workload: WorkloadInput = {
  id: 1,
  provider: "OpenAI",
  model: "GPT-4o",
  requests: 10000,
  inputTokens: 1000,
  outputTokens: 500,
  taskType: "General",
  qualityRequirement: "Balanced",
  repeatedPrefixPercent: 0,
  batchEligibilityPercent: 0,
};

const verifiedCandidates: ModelCapability[] = [
  {
    provider: "Mistral",
    model: "Mistral Small 4",
    qualityTier: "Balanced",
    supportedTasks: ["General", "Summarization"],
    recommendedForSelection: true,
    sourceUrl: "https://docs.mistral.ai/",
  },
];

describe("Model Selection Service", () => {
  it("returns no candidates when capability metadata is empty", () => {
    const result = selectModelForWorkload(workload, []);

    expect(result.status).toBe("no-verified-candidates");
    expect(result.recommendation).toBeNull();
  });

  it("does not recommend a model that fails quality requirements", () => {
    const candidates: ModelCapability[] = [
      {
        ...verifiedCandidates[0],
        qualityTier: "Cost-optimized",
      },
    ];

    const result = selectModelForWorkload(workload, candidates);

    expect(result.status).toBe("no-verified-candidates");
    expect(result.recommendation).toBeNull();
  });

  it("does not recommend a model for an unsupported task", () => {
    const candidates: ModelCapability[] = [
      {
        ...verifiedCandidates[0],
        supportedTasks: ["Coding"],
      },
    ];

    const result = selectModelForWorkload(workload, candidates);

    expect(result.status).toBe("no-verified-candidates");
    expect(result.recommendation).toBeNull();
  });

  it("does not recommend a model with missing capability evidence", () => {
    const candidates: ModelCapability[] = [
      { ...verifiedCandidates[0], sourceUrl: "", supportedTasks: [] },
    ];
    const result = selectModelForWorkload(workload, candidates);
    expect(result.status).toBe("no-verified-candidates");
    expect(result.recommendation).toBeNull();
  });

  it("does not recommend an unknown or unpriced model", () => {
    const candidates: ModelCapability[] = [
      {
        ...verifiedCandidates[0],
        model: "Unknown Model",
      },
    ];

    const result = selectModelForWorkload(workload, candidates);

    expect(result.status).toBe("no-verified-candidates");
    expect(result.recommendation).toBeNull();
  });

  it("does not recommend deprecated or disabled candidates", () => {
    const candidates: ModelCapability[] = [
      {
        ...verifiedCandidates[0],
        provider: "OpenAI",
        model: "GPT-4o",
      },
    ];

    const result = selectModelForWorkload(workload, candidates);

    expect(result.status).toBe("no-verified-candidates");
    expect(result.recommendation).toBeNull();
  });

  it("returns unavailable when current model pricing is missing", () => {
    const unknownWorkload: WorkloadInput = {
      ...workload,
      model: "Unknown Model",
    };

    const result = selectModelForWorkload(
      unknownWorkload,
      verifiedCandidates
    );

    expect(result.status).toBe("current-pricing-unavailable");
    expect(result.recommendation).toBeNull();
  });
});
