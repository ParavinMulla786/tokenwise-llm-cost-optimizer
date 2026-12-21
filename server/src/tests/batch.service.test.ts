import { describe, expect, it } from "vitest";
import { calculateBatchSavings } from "../services/batch.service.js";
import type { WorkloadInput } from "../schemas/workload.schema.js";

const workload: WorkloadInput = {
  id: 1,
  provider: "Anthropic",
  model: "Claude Sonnet 5.5",
  requests: 100,
  inputTokens: 1000,
  outputTokens: 500,
  taskType: "General",
  qualityRequirement: "Balanced",
  repeatedPrefixPercent: 0,
  batchEligibilityPercent: 50,
};

describe("Batch Service", () => {
  it("applies the documented batch discount to eligible workload cost", () => {
    const result = calculateBatchSavings(workload);
    expect(result.eligibleRequests).toBe(50);
    expect(result.estimatedMonthlySavings).toBe(0.175);
    expect(result.savingsAvailable).toBe(true);
  });

  it("uses the supplied remaining spend so batch does not reuse pre-cache spend", () => {
    const result = calculateBatchSavings(workload, 10);
    expect(result.estimatedMonthlySavings).toBe(2.5);
  });

  it("does not calculate savings when eligibility is zero", () => {
    expect(calculateBatchSavings({ ...workload, batchEligibilityPercent: 0 }).savingsAvailable).toBe(false);
  });

  it("does not calculate savings for deprecated or unknown models", () => {
    expect(calculateBatchSavings({ ...workload, provider: "OpenAI", model: "GPT-4o" }).savingsAvailable).toBe(false);
    expect(calculateBatchSavings({ ...workload, model: "Unknown Model" }).savingsAvailable).toBe(false);
  });

  it("does not report savings for zero requests", () => {
    expect(calculateBatchSavings({ ...workload, requests: 0 }).estimatedMonthlySavings).toBe(0);
  });
});
