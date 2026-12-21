import { describe, expect, it } from "vitest";
import { isValidWorkloadFieldNumber } from "./workload-validation";

describe("workload numeric validation", () => {
  it("requires integer request and token counts", () => {
    expect(isValidWorkloadFieldNumber(12, 1_000_000_000, true)).toBe(true);
    expect(isValidWorkloadFieldNumber(12.5, 10_000_000, true)).toBe(false);
  });

  it("accepts decimal percentages within backend bounds", () => {
    expect(isValidWorkloadFieldNumber(12.5, 100, false)).toBe(true);
    expect(isValidWorkloadFieldNumber(100, 100, false)).toBe(true);
    expect(isValidWorkloadFieldNumber(100.1, 100, false)).toBe(false);
    expect(isValidWorkloadFieldNumber(Number.NaN, 100, false)).toBe(false);
  });
});
