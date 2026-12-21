
import { describe, it, expect } from "vitest";
import {
  calculateWorkloadCost,
  calculateTotalCost,
} from "../services/cost.service.js";
import type { WorkloadInput } from "../schemas/workload.schema.js";

const sampleWorkload: WorkloadInput = {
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

describe("Cost Service", () => {
  it("calculates input and output costs correctly", () => {
    const result = calculateWorkloadCost(sampleWorkload);

    expect(result.inputCost).toBe(25);
    expect(result.outputCost).toBe(50);
    expect(result.totalCost).toBe(75);
    expect(result.pricingAvailable).toBe(true);
  });

  it("calculates the supplied 100,000-request GPT-4o workload", () => {
    const result = calculateWorkloadCost({
      ...sampleWorkload,
      requests: 100_000,
      inputTokens: 2_000,
      outputTokens: 500,
    });

    expect(result.monthlyInputTokens).toBe(200_000_000);
    expect(result.monthlyOutputTokens).toBe(50_000_000);
    expect(result.inputCost).toBe(500);
    expect(result.outputCost).toBe(500);
    expect(result.totalCost).toBe(1_000);
  });

  it("calculates the supplied GPT-4o workload at $75 independently of optimization inputs", () => {
    const result = calculateWorkloadCost({
      ...sampleWorkload,
      taskType: "Customer Support",
      repeatedPrefixPercent: 50,
      batchEligibilityPercent: 30,
    });
    expect(result.totalCost).toBe(75);
    expect(result.inputCost).toBe(25);
    expect(result.outputCost).toBe(50);
  });

  it("returns unavailable pricing for unknown models", () => {
    const workload: WorkloadInput = {
      ...sampleWorkload,
      model: "Unknown Model",
    };

    const result = calculateWorkloadCost(workload);

    expect(result.pricingAvailable).toBe(false);
    expect(result.totalCost).toBeNull();
    expect(result.inputCost).toBeNull();
    expect(result.sourceUrl).toBeUndefined();
  });

  it("returns zero cost when requests are zero", () => {
    const workload: WorkloadInput = {
      ...sampleWorkload,
      requests: 0,
    };

    const result = calculateWorkloadCost(workload);

    expect(result.totalCost).toBe(0);
  });

  it("calculates total cost across multiple workloads", () => {
    const secondWorkload: WorkloadInput = {
      ...sampleWorkload,
      id: 2,
      requests: 5000,
    };

    const result = calculateTotalCost([
      sampleWorkload,
      secondWorkload,
    ]);

    expect(result.totalMonthlyCost).toBe(112.5);
    expect(result.pricingCoverage.priced).toBe(2);
    expect(result.pricingCoverage.unpriced).toBe(0);
  });

  it("excludes unknown models from the total", () => {
    const unknownWorkload: WorkloadInput = {
      ...sampleWorkload,
      id: 2,
      model: "Unknown Model",
    };

    const result = calculateTotalCost([
      sampleWorkload,
      unknownWorkload,
    ]);

    expect(result.totalMonthlyCost).toBe(75);
    expect(result.pricingCoverage.priced).toBe(1);
    expect(result.pricingCoverage.unpriced).toBe(1);
  });

  it("returns traceable model pricing for a supported model", () => {
    const result = calculateWorkloadCost({ ...sampleWorkload, provider: "Mistral", model: "Mistral Small 4" });
    expect(result.inputCost).toBe(1.5);
    expect(result.outputCost).toBe(3);
    expect(result.sourceUrl).toBe("https://docs.mistral.ai/inference/pricing");
  });

  it("handles zero requests and zero token counts", () => {
    expect(calculateWorkloadCost({ ...sampleWorkload, requests: 0 }).totalCost).toBe(0);
    expect(calculateWorkloadCost({ ...sampleWorkload, inputTokens: 0, outputTokens: 0 }).totalCost).toBe(0);
  });
});

