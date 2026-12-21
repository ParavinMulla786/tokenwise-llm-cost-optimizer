import { describe, expect, it } from "vitest";
import { pricingCatalog, pricingEntrySchema, findModelPricing } from "../data/pricing.js";

describe("pricing metadata", () => {
  it("has a source and verification date for every catalog price", () => {
    expect(pricingCatalog.length).toBe(3);
    for (const entry of pricingCatalog) {
      expect(pricingEntrySchema.safeParse(entry).success).toBe(true);
      expect(URL.canParse(entry.sourceUrl)).toBe(true);
      expect(entry.verifiedAt).toBe("2026-12-20");
    }
  });

  it("rejects missing, malformed, and out-of-range pricing metadata", () => {
    const entry = pricingCatalog[0];
    expect(pricingEntrySchema.safeParse({ ...entry, sourceUrl: "not a URL" }).success).toBe(false);
    expect(pricingEntrySchema.safeParse({ ...entry, verifiedAt: "yesterday" }).success).toBe(false);
    expect(pricingEntrySchema.safeParse({ ...entry, inputPricePerMillion: -1 }).success).toBe(false);
    expect(pricingEntrySchema.safeParse({ ...entry, batchDiscountPercent: 101 }).success).toBe(false);
    expect(pricingEntrySchema.safeParse({ ...entry, batchSourceUrl: undefined }).success).toBe(false);
    const { outputPricePerMillion: _output, ...missingOutput } = entry;
    expect(pricingEntrySchema.safeParse(missingOutput).success).toBe(false);
  });

  it("returns null for models without verified pricing", () => {
    expect(findModelPricing("Gemini", "Unknown")).toBeNull();
  });
});
