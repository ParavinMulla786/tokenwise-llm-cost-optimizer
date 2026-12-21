
import { describe, it, expect } from "vitest";
import { calculateCachingSavings } from "../services/caching.service.js";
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
  repeatedPrefixPercent: 50,
  batchEligibilityPercent: 0,
};

describe("Caching Service", () => {
  it("does not calculate savings for deprecated models", () => {
    const result = calculateCachingSavings(sampleWorkload);

    expect(result.savingsAvailable).toBe(false);
    expect(result.estimatedMonthlySavings).toBe(0);
  });

  it("does not calculate savings when repeated prefix is zero", () => {
    const workload = {
      ...sampleWorkload,
      provider: "Anthropic",
      model: "Claude Sonnet 5.5",
      repeatedPrefixPercent: 0,
    } as WorkloadInput;

    const result = calculateCachingSavings(workload);

    expect(result.savingsAvailable).toBe(false);
    expect(result.estimatedMonthlySavings).toBe(0);
  });

  it("returns unavailable for unknown models", () => {
    const workload = {
      ...sampleWorkload,
      model: "Unknown Model",
    };

    const result = calculateCachingSavings(workload);

    expect(result.savingsAvailable).toBe(false);
    expect(result.estimatedMonthlySavings).toBe(0);
  });

  
it("returns zero savings when cached pricing is unavailable", () => {
  const workload: WorkloadInput = {
    ...sampleWorkload,
    provider: "Mistral",
    model: "Mistral Small 4",
  };

  const result = calculateCachingSavings(workload);

  expect(result.savingsAvailable).toBe(false);
  expect(result.estimatedMonthlySavings).toBe(0);
});

it("calculates cached reads after one cache write", () => {
  const result = calculateCachingSavings({
    ...sampleWorkload,
    provider: "Anthropic",
    model: "Claude Sonnet 5.5",
    requests: 2,
    inputTokens: 1000,
    repeatedPrefixPercent: 50,
  });
  expect(result.eligibleInputTokens).toBe(1000);
  expect(result.normalInputCost).toBe(0.002);
  expect(result.cacheWriteCost).toBe(0.00125);
  expect(result.cachedInputCost).toBe(0.00005);
  expect(result.estimatedMonthlySavings).toBe(0.0007);
});

it("returns zero savings for a zero-request workload", () => {
  const result = calculateCachingSavings({
    ...sampleWorkload,
    provider: "Anthropic",
    model: "Claude Sonnet 5.5",
    requests: 0,
  });
  expect(result.estimatedMonthlySavings).toBe(0);
});

});
