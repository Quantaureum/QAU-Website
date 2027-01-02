/**
 * Airdrop registration endpoint — production site port with the v2 sybil
 * scoring integrated. Flow (defense design v2):
 *
 *   campaign window → auth session (GitHub OAuth) → verified account →
 *   idempotency (L5) → address validation → X binding (L4) → Turnstile (L1)
 *   → IP cap (L3) → sybil score (L6-v2) → insert with auto disposition
 *   → invite ledger (optional inviteCode, B-tier viral loop)
 *
 * Response contract: every body carries a machine-readable `code` field
 * (plus `success`); the client maps codes to localized copy — no
 * user-facing prose on the server side.
 */

import { NextRequest, NextResponse } from "next/server"

import {
  campaignPhase,
  getAirdropConfig,
  getInviteBonusConfig,
  isValidXHandle,
} from "@/lib/airdrop/airdropConfig"
import { resolveAuthUser } from "@/lib/airdrop/authSession"
import {
  createAirdropRegistrationGuarded,
  findAirdropByAddress,
  findAirdropByUserId,
  findAirdropByXHandle,
  getRecentAirdropGrowth,
  hasDatabase,
  updateAirdropSybilResult,
} from "@/lib/airdrop/database"
import { assessGithubQuality } from "@/lib/airdrop/githubQuality"
import {
  createInviteRelation,
  findApprovedInviterByInviteCode,
  recordInviteApprovalSideEffects,
} from "@/lib/airdrop/inviteStore"
import { IP_GUARD_CONFIG } from "@/lib/airdrop/ipGuard"
import { isIndonesianMobileReview, lookupIpRisk } from "@/lib/airdrop/ipRisk"
import { verifyTurnstile } from "@/lib/airdrop/turnstile"
import { trustedClientIp } from "@/lib/security/clientIp"
import {
  collectSignals,
  ipv4Subnet24,
  ipv6Subnet64,
  isSharedByDesignEmailDomain,
} from "@/lib/sybil/signals"
import {
  applyUnknownSignalGate,
  dispositionForScore,
} from "@/lib/sybil/stateMachine"

export const dynamic = "force-dynamic"

function jsonResponse(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, { status })
}

function nullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function nullableIsoDate(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString()
  return typeof value === "string" && value ? value : null
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (!hasDatabase()) {
    return jsonResponse({ success: false, code: "system_not_configured" }, 503)
  }
  const cfg = getAirdropConfig()

  const phase = campaignPhase(new Date(), cfg)
  if (phase === "not_started")
    return jsonResponse({ success: false, code: "campaign_not_started" }, 403)
  if (phase === "ended")
    return jsonResponse({ success: false, code: "campaign_ended" }, 410)

  const user = await resolveAuthUser(req)
  const uid = String(user?.uid ?? "")
  const userEmail = String(user?.email ?? "")
  const userVerified = user?.is_verified === true
  if (!user) return jsonResponse({ success: false, code: "not_logged_in" }, 401)
  if (!userVerified) {
    return jsonResponse({ success: false, code: "verify_first" }, 403)
  }

  const existing = await findAirdropByUserId(String(user.uid))
  if (existing) {
    return jsonResponse(
      {
        success: true,
        code: "already_registered",
        registration: existing,
        alreadyRegistered: true,
      },
      200
    )
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ success: false, code: "invalid_request" }, 400)
  }

  const walletAddress = String(body.walletAddress || "").trim()
  if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
    return jsonResponse({ success: false, code: "invalid_wallet" }, 400)
  }

  const xHandle = cfg.requireSocial
    ? String(body.xHandle || "")
        .trim()
        .replace(/^@/, "") || null
    : null
  if (cfg.requireSocial && (!xHandle || !isValidXHandle(xHandle))) {
    return jsonResponse({ success: false, code: "invalid_x_handle" }, 400)
  }
  if (xHandle) {
    const taken = await findAirdropByXHandle(xHandle)
    if (taken)
      return jsonResponse({ success: false, code: "x_handle_taken" }, 409)
  }
  const addrTaken = await findAirdropByAddress(walletAddress)
  if (addrTaken)
    return jsonResponse({ success: false, code: "wallet_taken" }, 409)

  // Client IP: only the proxy-appended tail of X-Forwarded-For is trusted
  // (see src/lib/security/clientIp.ts). The leftmost entry is client-supplied
  // and must never key a security control.
  const ip = trustedClientIp(req.headers)

  // L1: Turnstile
  const turnstile = await verifyTurnstile(
    (body.turnstileToken as string | undefined) || null,
    ip
  )
  if (!turnstile.ok) {
    // reason is already a machine code (see turnstile.ts)
    return jsonResponse(
      { success: false, code: turnstile.reason || "turnstile_failed" },
      403
    )
  }

  // Global circuit breaker: during an abnormal campaign-wide registration
  // spike, fail retryably (no row inserted, no permanent rejection) while the
  // s7 payout guard independently pauses the distributor.
  const growth = await getRecentAirdropGrowth()
  if (growth.last10m >= 20 || growth.last1h >= 100 || growth.last24h >= 500) {
    return jsonResponse({ success: false, code: "system_not_configured" }, 503)
  }

  // Server-side IP/ASN reputation (proxy/hosting detection). Failure or an
  // unrecognised IP becomes "unknown" and is auto-rejected unless the GitHub
  // account is established below (no manual review queue).
  const ipRisk = await lookupIpRisk(ip)

  // L3/L6-v2: the per-IP cap and the cluster signal counts are read inside
  // the advisory-locked registration transaction (audit run-05), so
  // concurrent registrations observe each other's inserts instead of all
  // scoring against the same pre-insert snapshot.
  const subnet = ipv4Subnet24(ip) ?? ipv6Subnet64(ip) ?? ""
  const emailDomain = userEmail.split("@")[1] || ""
  // A shared GitHub-issued noreply domain is not a sybil signal (every GitHub
  // signup shares it) — skip the DB count so the email-domain-batch rule
  // cannot false-positive GitHub registrations.
  const countedEmailDomain = isSharedByDesignEmailDomain(emailDomain)
    ? ""
    : emailDomain
  const addrPrefix = walletAddress.toLowerCase().slice(2, 6) // first 4 hex chars

  const created = await createAirdropRegistrationGuarded({
    userId: uid,
    email: userEmail,
    walletAddress,
    ipAddress: ip,
    ipPrefix24: subnet,
    addressPrefix: addrPrefix,
    emailDomain: countedEmailDomain,
    amount: cfg.amountPerUser,
    xHandle,
    socialStatus: cfg.requireSocial ? "unverified" : "skipped",
    maxSlots: cfg.maxSlots,
    maxPerIp: IP_GUARD_CONFIG.airdropMaxPerIp,
    ipAsn: ipRisk.asn,
    ipOrg: ipRisk.org,
    ipCountry: ipRisk.country,
    ipProxy: ipRisk.proxy,
    ipHosting: ipRisk.hosting,
    ipMobile: ipRisk.mobile,
    ipRisk: ipRisk.riskLevel,
    maxPerHighRiskAsn: 2,
  })

  if (!created) {
    const raced = await findAirdropByUserId(uid)
    if (raced)
      return jsonResponse(
        {
          success: true,
          code: "already_registered",
          registration: raced,
          alreadyRegistered: true,
        },
        200
      )
    // The insert is skipped when a unique constraint is hit: an address or a
    // handle can already be claimed by another registration.
    const addrConflict = await findAirdropByAddress(walletAddress)
    if (addrConflict)
      return jsonResponse({ success: false, code: "wallet_taken" }, 409)
    if (xHandle) {
      const handleConflict = await findAirdropByXHandle(xHandle)
      if (handleConflict)
        return jsonResponse({ success: false, code: "x_handle_taken" }, 409)
    }
    return jsonResponse(
      {
        success: false,
        code: "slots_full",
        maxSlots: cfg.maxSlots,
        budgetQau: cfg.budgetQau,
      },
      403
    )
  }

  const registration = created.registration
  const { sameSubnet, sameEmailDomain, sameAddrPrefix } = created.signals
  const rejectByIp = created.rejectedByIp
  const blockedByGuard =
    rejectByIp || created.rejectedByAsn || registration.status === "rejected"
  const githubQuality = assessGithubQuality({
    publicRepos: nullableNumber(user?.github_public_repos),
    followers: nullableNumber(user?.github_followers),
    following: nullableNumber(user?.github_following),
    lastPublicEventAt: nullableIsoDate(user?.github_last_event_at),
    activityKnown: user?.github_activity_known === true,
    recentRepos30d: nullableNumber(user?.github_recent_repos30d),
  })
  const authIat = typeof user?.auth_iat === "number" ? user.auth_iat : null
  const authAgeSeconds =
    authIat !== null ? Math.floor(Date.now() / 1000) - authIat : null

  // L6-v2: score inputs are collected server-side only. Client-asserted
  // profile metrics (previously body.xUserMetrics) are never used for
  // scoring — a fabricated "aged account with many followers" would be
  // auto-approved and enter the payout queue.
  const rpcUrl =
    process.env.QAU_RPC_URL_MAINNET || "https://rpc.quantaureum.com/"
  const collection = await collectSignals(
    {
      sameSubnetRegistrations: sameSubnet,
      sameEmailDomainRegistrations: sameEmailDomain,
      sameSubnetPayoutAddresses: sameAddrPrefix,
      // No server-side X API source exists in this repo: X metrics stay
      // unknown here and the async verifier job can refine them later.
      xUser: null,
      // The address is submitted in this same request, so this signal is not
      // measurable at registration; it must not be treated as favourable.
      registrationToAddressSeconds: null,
      tierB: null,
    },
    {
      email: userEmail,
      registrationIp: ip,
      address: walletAddress,
      rpcUrl,
      now: new Date(),
    }
  )
  const scored = collection.result
  const scoreRecord = { ...scored, scoredAt: new Date() }
  let disposition = dispositionForScore(scoreRecord)

  // Fail-closed: an automatic approval whose inputs are unknown (or whose
  // human check could not run) goes to manual review instead. X profile
  // signals only gate the flow when social binding is required.
  const missingSignals = collection.missing.filter(
    (signal) => signal !== "x-profile-signals" || cfg.requireSocial
  )
  if (turnstile.degraded) missingSignals.push("turnstile-verification")
  const gated = applyUnknownSignalGate(disposition, missingSignals)
  disposition = gated.disposition
  const hits = gated.hit ? [...scored.hits, gated.hit] : scored.hits

  // Deterministic server-side risk gate (2026-12-31): no manual review
  // queue. High-risk IPs are rejected unless the GitHub account is
  // established (followers >= 2 + public repos + no repo burst); dormant
  // low-risk residential users remain allowed; burst/timing/repo-burst
  // patterns are rejected automatically.
  const riskHits: { rule: string; penalty: number; detail: string }[] = []
  const rejectReasons: string[] = []
  const reviewReasons: string[] = []
  const highRiskIp = ipRisk.riskLevel === "high"
  const unknownIp = ipRisk.riskLevel === "unknown"
  const followers = nullableNumber(user?.github_followers)
  const publicRepos = nullableNumber(user?.github_public_repos)
  const followersOk = followers !== null && followers >= 2
  const hasPublicRepos = publicRepos !== null && publicRepos > 0
  const trustedVpnAccount =
    githubQuality.known &&
    followersOk &&
    hasPublicRepos &&
    !githubQuality.repoBurst
  const lowTrustAccount =
    !githubQuality.known ||
    !followersOk ||
    !hasPublicRepos ||
    githubQuality.repoBurst

  if (created.rejectedByAsn) {
    riskHits.push({
      rule: "high-risk-asn-daily-cap",
      penalty: 0,
      detail: `high-risk ASN ${ipRisk.asn || "unknown"} reached daily registration cap`,
    })
  }
  if (githubQuality.repoBurst) {
    rejectReasons.push(
      `GitHub repo burst: >20 public repos created in last 30 days (${githubQuality.detail})`
    )
  }
  if (highRiskIp) {
    if (!trustedVpnAccount) {
      rejectReasons.push(
        `high-risk IP with low-trust GitHub account (${ipRisk.detail}; ${githubQuality.detail})`
      )
    }
  } else if (unknownIp) {
    if (!trustedVpnAccount) {
      rejectReasons.push(
        `unknown IP risk with low-trust GitHub account (${ipRisk.detail}; ${githubQuality.detail})`
      )
    }
  }
  if (created.signals.recentSubnet10m >= 1) {
    rejectReasons.push(
      `burst: ${created.signals.recentSubnet10m + 1} registrations from same /24 within 10 minutes`
    )
  }
  if (isIndonesianMobileReview(ipRisk)) {
    reviewReasons.push(
      `Indonesian mobile network requires manual verification (${ipRisk.detail})`
    )
  }
  if (created.signals.recentGlobal60s >= 2 && lowTrustAccount) {
    rejectReasons.push(
      `global burst: ${created.signals.recentGlobal60s + 1} registrations within 60 seconds with low-trust GitHub account`
    )
  }
  if (authAgeSeconds !== null && authAgeSeconds >= 0 && authAgeSeconds < 5) {
    rejectReasons.push(`OAuth-to-register elapsed ${authAgeSeconds}s (<5s)`)
  }
  if (rejectReasons.length > 0) {
    riskHits.push({
      rule: "risk-gate",
      penalty: 0,
      detail: rejectReasons.join("; "),
    })
    disposition = "rejected"
  }
  if (disposition !== "rejected" && reviewReasons.length > 0) {
    riskHits.push({
      rule: "manual-review-id-mobile",
      penalty: 0,
      detail: reviewReasons.join("; "),
    })
    disposition = "hold"
  }
  // Manual review queue retired for all other rules; only the explicit
  // Indonesian-mobile review rule keeps a row in `hold` for manual review.
  if (disposition === "hold" && reviewReasons.length === 0) {
    riskHits.push({
      rule: "auto-reject-hold",
      penalty: 0,
      detail:
        "manual review queue retired; held dispositions are rejected automatically",
    })
    disposition = "rejected"
  }
  const allHits = riskHits.length ? [...hits, ...riskHits] : hits
  const effectiveDisposition: "approved" | "rejected" | "hold" =
    blockedByGuard || disposition === "rejected"
      ? "rejected"
      : disposition === "hold" || reviewReasons.length > 0
        ? "hold"
        : "approved"

  // Persist the refined score. The row was inserted with sybil_status
  // 'pending' so it cannot enter the payout queue before this lands.
  await updateAirdropSybilResult(
    uid,
    effectiveDisposition,
    scored.score,
    JSON.stringify(allHits),
    new Date()
  )
  registration.sybil_status = effectiveDisposition
  registration.sybil_score = scored.score
  registration.sybil_rules = JSON.stringify(allHits)

  // ---- B-tier invite ledger (plan §3.1, optional field) -----------------
  // The invite code is existence-checked ONLY and never blocks the main
  // flow: an unknown/duplicate code just records a machine hint. It is
  // NEVER passed to the sybil scorer — the scoring inputs above were built
  // and evaluated without it, by construction.
  const invite =
    effectiveDisposition === "approved"
      ? await handleInviteCode(
          body.inviteCode,
          registration.id,
          getInviteBonusConfig().enabled
        )
      : { accepted: false, reason: "none" as const }

  // Approval hook (plan §6-2): fire on the auto-approval path so the
  // invitee's relation is approved, the inviter's count advances and bonus
  // rounds generate. The invite layer's own failures must never fail a
  // completed registration — log and continue.
  let inviteCode: string | null = null
  if (effectiveDisposition === "approved") {
    try {
      const summary = await recordInviteApprovalSideEffects(registration.id)
      inviteCode = summary.inviteCode
    } catch (error) {
      console.error("invite approval hook failed:", error)
    }
  }

  return jsonResponse(
    {
      success: true,
      code:
        effectiveDisposition === "approved"
          ? "sybil_approved"
          : "sybil_rejected",
      registration,
      amount: cfg.amountPerUser,
      sybil: { score: scored.score, status: effectiveDisposition },
      invite,
      ...(effectiveDisposition === "approved" && inviteCode
        ? { inviteCode }
        : {}),
    },
    201
  )
}

type InviteHint = {
  accepted: boolean
  reason: "none" | "disabled" | "not_found" | "duplicate" | "self"
}

/**
 * Optional inviteCode handling: existence check against approved
 * registrations only, relation insert best-effort. Returns a machine hint
 * for the response; never throws into the main flow.
 */
async function handleInviteCode(
  rawCode: unknown,
  inviteeRegistrationId: number,
  featureEnabled: boolean
): Promise<InviteHint> {
  const code = typeof rawCode === "string" ? rawCode.trim() : ""
  if (!code) return { accepted: false, reason: "none" }
  if (!featureEnabled) return { accepted: false, reason: "disabled" }
  try {
    const inviterRegistrationId = await findApprovedInviterByInviteCode(code)
    if (!inviterRegistrationId) return { accepted: false, reason: "not_found" }
    if (inviterRegistrationId === inviteeRegistrationId) {
      return { accepted: false, reason: "self" }
    }
    const created = await createInviteRelation(
      inviterRegistrationId,
      inviteeRegistrationId
    )
    return created
      ? { accepted: true, reason: "none" }
      : { accepted: false, reason: "duplicate" }
  } catch (error) {
    // Invite bookkeeping is auxiliary — a failed lookup/insert must not
    // fail the registration itself.
    console.error("invite code handling failed:", error)
    return { accepted: false, reason: "not_found" }
  }
}
