import { NextResponse } from "next/server"

import { hasDatabase } from "@/lib/airdrop/database"
import { VALIDATOR_GRANT_CONFIG } from "@/lib/validatorGrant/config"
import {
  countValidatorGrantApplications,
  initValidatorGrantTables,
  listValidatorGrantWinners,
} from "@/lib/validatorGrant/database"

export const dynamic = "force-dynamic"

const WINNER_VISIBLE = new Set([
  "qualified_t1",
  "paid_t1",
  "qualified_t2",
  "paid_t2",
])

export async function GET(): Promise<NextResponse> {
  let applicationsTotal = 0
  let applicationsActive = 0
  let winners: Array<{
    validatorAddress: string
    countryCode: string
    countryName: string
    status: string
  }> = []
  if (hasDatabase()) {
    await initValidatorGrantTables()
    const counts = await countValidatorGrantApplications()
    applicationsTotal = counts.total
    applicationsActive = counts.active
    const rows = await listValidatorGrantWinners()
    winners = rows
      .filter((r) => WINNER_VISIBLE.has(r.status))
      .map((r) => ({
        validatorAddress: r.validator_address,
        countryCode: r.country_code,
        countryName: r.country_name,
        status: r.status,
      }))
  }
  return NextResponse.json({
    success: true,
    open: true,
    config: {
      maxValidators: VALIDATOR_GRANT_CONFIG.maxValidators,
      totalBudgetQau: VALIDATOR_GRANT_CONFIG.totalBudgetQau,
      rewardTotalQau: VALIDATOR_GRANT_CONFIG.rewardTotalQau,
      tranche1Qau: VALIDATOR_GRANT_CONFIG.tranche1Qau,
      tranche2Qau: VALIDATOR_GRANT_CONFIG.tranche2Qau,
      tranche1Days: VALIDATOR_GRANT_CONFIG.tranche1Days,
      tranche2Days: VALIDATOR_GRANT_CONFIG.tranche2Days,
      minStakeQau: VALIDATOR_GRANT_CONFIG.minStakeQau,
      minCores: VALIDATOR_GRANT_CONFIG.minCores,
      minRamGb: VALIDATOR_GRANT_CONFIG.minRamGb,
      minStorageGb: VALIDATOR_GRANT_CONFIG.minStorageGb,
      minBandwidthMbps: VALIDATOR_GRANT_CONFIG.minBandwidthMbps,
      requiredSyncMode: VALIDATOR_GRANT_CONFIG.requiredSyncMode,
      programStartAt: VALIDATOR_GRANT_CONFIG.programStartAt,
    },
    applicationsTotal,
    applicationsActive,
    countriesFilled: winners.length,
    winners,
  })
}
