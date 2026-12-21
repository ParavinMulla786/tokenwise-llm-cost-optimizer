export type CapacityResult = {
  eligibleSpend: number;
  discountPercent: number;
  estimatedMonthlySavings: number;
  finalEligibleSpend: number;
  available: boolean;
  message: string;
};

const METERLINE_CAPACITY_DISCOUNT_PERCENT = 20;

export function calculateCapacitySavings(
  eligibleSpend: number,
  offerEligible: boolean
): CapacityResult {
  if (
    !Number.isFinite(eligibleSpend) ||
    eligibleSpend < 0
  ) {
    throw new Error("Eligible spend must be a non-negative number.");
  }

  if (!offerEligible || eligibleSpend === 0) {
    return {
      eligibleSpend,
      discountPercent: METERLINE_CAPACITY_DISCOUNT_PERCENT,
      estimatedMonthlySavings: 0,
      finalEligibleSpend: eligibleSpend,
      available: false,
      message:
        "The hypothetical Meterline capacity offer is not applicable.",
    };
  }

  const savings =
    eligibleSpend *
    (METERLINE_CAPACITY_DISCOUNT_PERCENT / 100);

  return {
    eligibleSpend,
    discountPercent: METERLINE_CAPACITY_DISCOUNT_PERCENT,
    estimatedMonthlySavings: Number(savings.toFixed(8)),
    finalEligibleSpend: Number(
      (eligibleSpend - savings).toFixed(8)
    ),
    available: true,
    message:
      "Hypothetical Meterline capacity discount. This is an illustrative offer, not a verified provider discount.",
  };
}