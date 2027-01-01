import { randomUUID } from "crypto"

import { NextRequest, NextResponse } from "next/server"

import { hasDatabase } from "@/lib/airdrop/database"
import { verifyTurnstile } from "@/lib/airdrop/turnstile"
import { trustedClientIp } from "@/lib/security/clientIp"
import { VALIDATOR_GRANT_CONFIG } from "@/lib/validatorGrant/config"
import {
  getCountryName,
  isValidCountryCode,
} from "@/lib/validatorGrant/countries"
import {
  createValidatorGrantApplication,
  findValidatorGrantByValidator,
} from "@/lib/validatorGrant/database"

export const dynamic = "force-dynamic"

function jsonResponse(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, { status })
}

function trimStr(value: unknown, max = 255): string {
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function parsePositiveInt(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) && Number.isInteger(n) && n >= 0 ? n : null
}

const HEX_ADDRESS = /^0x[a-fA-F0-9]{40}$/
const QAU_ADDRESS = /^QAU[A-Z0-9]{20,80}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ENDPOINT =
  /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+|(?:\d{1,3}\.){3}\d{1,3})(?::\d{1,5})?$/

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!hasDatabase()) {
    return jsonResponse({ success: false, code: "system_not_configured" }, 503)
  }
  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return jsonResponse({ success: false, code: "invalid_request" }, 400)
  }

  const validatorAddress = trimStr(body.validatorAddress, 66).toLowerCase()
  if (!HEX_ADDRESS.test(validatorAddress)) {
    return jsonResponse(
      { success: false, code: "invalid_validator_address" },
      400
    )
  }
  const payoutAddress = trimStr(body.payoutAddress, 128)
  if (!HEX_ADDRESS.test(payoutAddress) && !QAU_ADDRESS.test(payoutAddress)) {
    return jsonResponse({ success: false, code: "invalid_payout_address" }, 400)
  }
  const countryCode = trimStr(body.countryCode, 2).toUpperCase()
  if (
    !isValidCountryCode(countryCode) ||
    (VALIDATOR_GRANT_CONFIG.excludedCountryCodes as readonly string[]).includes(
      countryCode
    )
  ) {
    return jsonResponse({ success: false, code: "invalid_country" }, 400)
  }
  const nodeEndpoint = trimStr(body.nodeEndpoint, 255)
  if (!ENDPOINT.test(nodeEndpoint)) {
    return jsonResponse({ success: false, code: "invalid_node_endpoint" }, 400)
  }

  const cores = parsePositiveInt(body.cores)
  const ramGb = parsePositiveInt(body.ramGb)
  const storageGb = parsePositiveInt(body.storageGb)
  const bandwidthMbps = parsePositiveInt(body.bandwidthMbps)
  if (
    cores === null ||
    cores < VALIDATOR_GRANT_CONFIG.minCores ||
    ramGb === null ||
    ramGb < VALIDATOR_GRANT_CONFIG.minRamGb ||
    storageGb === null ||
    storageGb < VALIDATOR_GRANT_CONFIG.minStorageGb ||
    bandwidthMbps === null ||
    bandwidthMbps < VALIDATOR_GRANT_CONFIG.minBandwidthMbps
  ) {
    return jsonResponse({ success: false, code: "specs_below_minimum" }, 400)
  }
  const syncMode = trimStr(body.syncMode, 16).toLowerCase()
  if (syncMode !== VALIDATOR_GRANT_CONFIG.requiredSyncMode) {
    return jsonResponse({ success: false, code: "sync_mode_not_full" }, 400)
  }

  const contactEmail = trimStr(body.contactEmail, 255)
  if (!EMAIL.test(contactEmail)) {
    return jsonResponse({ success: false, code: "invalid_email" }, 400)
  }
  const contactTelegram = trimStr(body.contactTelegram, 100) || null
  const contactGithub = trimStr(body.contactGithub, 100) || null
  const notes = trimStr(body.notes, 2000) || null

  const existing = await findValidatorGrantByValidator(validatorAddress)
  if (existing) {
    return jsonResponse({ success: false, code: "already_applied" }, 409)
  }

  const ip = trustedClientIp(req.headers)
  const ts = await verifyTurnstile(
    typeof body.turnstileToken === "string" ? body.turnstileToken : undefined,
    ip === "unknown" ? undefined : ip
  )
  if (!ts.ok) {
    return jsonResponse({ success: false, code: "captcha_failed" }, 400)
  }

  const uid = `vg-${randomUUID()}`
  try {
    const row = await createValidatorGrantApplication({
      uid,
      validatorAddress,
      payoutAddress,
      countryCode,
      countryName: getCountryName(countryCode, "en"),
      nodeEndpoint,
      cores,
      ramGb,
      storageGb,
      bandwidthMbps,
      syncMode,
      contactEmail,
      contactTelegram,
      contactGithub,
      notes,
      applicantIp: ip,
      turnstileDegraded: ts.degraded,
    })
    return jsonResponse(
      { success: true, code: "submitted", uid: row.uid, status: row.status },
      201
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : ""
    if (/duplicate key/i.test(message)) {
      return jsonResponse({ success: false, code: "already_applied" }, 409)
    }
    console.error("[validator-grant] insert failed:", message)
    return jsonResponse({ success: false, code: "server_error" }, 500)
  }
}
