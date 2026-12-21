import { describe, it, expect } from "vitest";
import {
  optimizeWorkload,
  optimizeWorkloads,
} from "../services/optimization.service.js";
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

describe("Optimization Service", () => {
  it("calculates original cost without optimization", () => {
    const result = optimizeWorkload(sampleWorkload);
    expect(result.pricingAvailable).toBe(true);
    expect(result.currentMonthlyCost).toBe(75);
    expect(result.finalMonthlyCost).toBe(75);
    expect(result.totalSavings).toBe(0);
  });

  it("applies the hypothetical 20% capacity discount", () => {
    const result = optimizeWorkload(sampleWorkload, {
      capacityOfferEligible: true,
    });
    expect(result.capacitySavings).toBe(15);
    expect(result.finalMonthlyCost).toBe(60);
    expect(result.totalSavings).toBe(15);
    expect(result.savingsPercentage).toBe(20);
  });

  it("does not double-count savings", () => {
    const result = optimizeWorkload(sampleWorkload, {
      capacityOfferEligible: true,
    });
    const componentSavings =
      result.modelSelectionSavings +
      result.cachingSavings +
      result.batchSavings +
      result.capacitySavings;
    expect(result.totalSavings).toBe(15);
    expect(componentSavings).toBe(15);
  });

  it("marks unknown model pricing unavailable", () => {
    const result = optimizeWorkload({
      ...sampleWorkload,
      model: "Unknown Model",
    });
    expect(result.pricingAvailable).toBe(false);
    expect(result.currentMonthlyCost).toBeNull();
    expect(result.finalMonthlyCost).toBeNull();
    expect(result.totalSavings).toBe(0);
  });

  it("aggregates multiple workloads", () => {
    const result = optimizeWorkloads([
      sampleWorkload,
      { ...sampleWorkload, id: 2, requests: 5000 },
    ]);
    expect(result.summary.totalWorkloads).toBe(2);
    expect(result.summary.pricedWorkloads).toBe(2);
    expect(result.summary.unpricedWorkloads).toBe(0);
    expect(result.summary.currentMonthlyCost).toBe(112.5);
    expect(result.summary.finalMonthlyCost).toBe(112.5);
    expect(result.summary.totalMonthlySavings).toBe(0);
  });

  it("excludes unpriced workloads from optimization totals", () => {
    const result = optimizeWorkloads([
      sampleWorkload,
      { ...sampleWorkload, id: 2, model: "Unknown Model" },
    ]);
    expect(result.summary.totalWorkloads).toBe(2);
    expect(result.summary.pricedWorkloads).toBe(1);
    expect(result.summary.unpricedWorkloads).toBe(1);
    expect(result.summary.currentMonthlyCost).toBe(75);
    expect(result.summary.totalMonthlySavings).toBe(0);
  });

  it("applies cache and batch sequentially without overlapping the same spend", () => {
    const workload: WorkloadInput = {
      ...sampleWorkload,
      provider: "Anthropic",
      model: "Claude Sonnet 5.5",
      requests: 10,
      inputTokens: 1_000_000,
      outputTokens: 0,
      repeatedPrefixPercent: 100,
      batchEligibilityPercent: 50,
    };
    const result = optimizeWorkload(workload);
    const components = result.modelSelectionSavings + result.cachingSavings + result.batchSavings + result.capacitySavings;
    expect(result.cachingSavings).toBeGreaterThan(0);
    expect(result.batchSavings).toBeGreaterThan(0);
    expect(result.totalSavings).toBeCloseTo(components, 8);
    expect(result.finalMonthlyCost).toBeCloseTo((result.selectedMonthlyCost ?? 0) - result.cachingSavings - result.batchSavings, 8);
  });

  it("does not apply batch savings to a deprecated model", () => {
    const result = optimizeWorkload({ ...sampleWorkload, batchEligibilityPercent: 100 });
    expect(result.batchSavings).toBe(0);
    expect(result.optimizations.batch).toContain("non-deprecated");
  });
});

