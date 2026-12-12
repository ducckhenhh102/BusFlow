export interface CancelPolicyTier {
  minHours?: number;
  minHoursBefore?: number;
  feePercent: number;
}

export interface CancelPolicyConfig {
  tiers?: CancelPolicyTier[];
}

const DEFAULT_TIERS: CancelPolicyTier[] = [
  { minHours: 24, feePercent: 10 },
  { minHours: 4, feePercent: 30 },
];

export function evaluateCancelPolicy(
  hoursBeforeDeparture: number,
  policyConfig?: CancelPolicyConfig,
): { eligible: boolean; feePercent: number } {
  const getMinHours = (t: CancelPolicyTier) => t.minHours ?? t.minHoursBefore ?? Infinity;
  const tiers = [...(policyConfig?.tiers?.length ? policyConfig.tiers : DEFAULT_TIERS)].sort(
    (a, b) => getMinHours(b) - getMinHours(a),
  );
  for (const tier of tiers) {
    if (hoursBeforeDeparture >= getMinHours(tier)) {
      return { eligible: true, feePercent: tier.feePercent };
    }
  }
  return { eligible: false, feePercent: 100 };
}
