/**
 * Early Validator Grant Program configuration (founder-approved 2027-01-01).
 *
 * First 100 external validator nodes, one per country (the first eligible
 * validator to become active in that country). Each qualified validator earns
 * 5,000 QAU split into two tranches: 2,000 QAU after 30 days of stable active
 * operation and 3,000 QAU after 90 days from activation.
 */
export const VALIDATOR_GRANT_CONFIG = {
  maxValidators: 100,
  totalBudgetQau: 500000,
  rewardTotalQau: 5000,
  tranche1Qau: 2000,
  tranche2Qau: 3000,
  tranche1Days: 30,
  tranche2Days: 90,
  minStakeQau: 32,
  minCores: 8,
  minRamGb: 16,
  minStorageGb: 1024,
  minBandwidthMbps: 100,
  requiredSyncMode: "full",
  programStartAt: "2027-01-01T00:00:00.000Z",
  excludedCountryCodes: ["CU", "IR", "KP", "SY"],
  fundingWallet:
    "R2 community account (0x619ed75fb3262f491688b6d6dd7591ee72fbf6da)",
} as const

export type ValidatorGrantStatus =
  | "submitted"
  | "approved"
  | "rejected"
  | "qualified_t1"
  | "paid_t1"
  | "qualified_t2"
  | "paid_t2"
  | "disqualified"

export const VALIDATOR_GRANT_STATUSES: readonly ValidatorGrantStatus[] = [
  "submitted",
  "approved",
  "rejected",
  "qualified_t1",
  "paid_t1",
  "qualified_t2",
  "paid_t2",
  "disqualified",
]

export const WINNER_STATUSES: readonly ValidatorGrantStatus[] = [
  "qualified_t1",
  "paid_t1",
  "qualified_t2",
  "paid_t2",
]
