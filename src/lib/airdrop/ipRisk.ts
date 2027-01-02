/**
 * Server-side IP / ASN risk assessment for airdrop registration.
 *
 * Uses ip-api.com (free, no key) to classify the registration source IP as
 * residential/low-risk vs proxy/hosting (high-risk). Results are cached in
 * process memory to stay well below the API's free rate limit and to keep the
 * registration path fast. A failed or unrecognised lookup is returned as
 * "unknown" — callers fail closed to manual review instead of auto-approving.
 */

export type IpRiskLevel = "low" | "high" | "unknown"

export interface IpRiskResult {
  status: "ok" | "unknown"
  proxy: boolean
  hosting: boolean
  mobile: boolean
  /** ASN code such as AS63023, or empty when unknown. */
  asn: string
  org: string
  country: string
  city: string
  riskLevel: IpRiskLevel
  detail: string
}

interface IpApiResponse {
  status?: string
  message?: string
  query?: string
  proxy?: boolean
  hosting?: boolean
  mobile?: boolean
  as?: string
  isp?: string
  org?: string
  country?: string
  regionName?: string
  city?: string
}

const API_BASE = "http://ip-api.com/json/"
const FIELDS =
  "status,message,proxy,hosting,mobile,as,isp,org,country,regionName,city,query"
const OK_TTL_MS = 24 * 60 * 60 * 1000
const UNKNOWN_TTL_MS = 5 * 60 * 1000
const MAX_CACHE_ENTRIES = 5000

const cache = new Map<string, { expires: number; result: IpRiskResult }>()

export function resetIpRiskCacheForTests(): void {
  cache.clear()
}

function unknownResult(detail: string): IpRiskResult {
  return {
    status: "unknown",
    proxy: false,
    hosting: false,
    mobile: false,
    asn: "",
    org: "",
    country: "",
    city: "",
    riskLevel: "unknown",
    detail,
  }
}

// Known hosting/cloud/CDN/VPN provider tokens that occasionally slip through
// ip-api's proxy/hosting flags (e.g. netcup, ZOUTER). Checked against ASN+org.
const HOSTING_ORG_RE =
  /(hosting|host\b|datacenter|data center|cloud|server|vps|vpn|proxy|netcup|ovh|oracle|scaleway|psychz|datacamp|m247|leaseweb|digitalocean|linode|vultr|contabo|hetzner|akari|zouter|gthost|telehost|host universal|it7 networks|evoxt|herza|ikouu)/i

export function isKnownHostingOrg(text: string): boolean {
  return HOSTING_ORG_RE.test(text || "")
}

// Indonesian mobile carriers observed in the 2027-01-02 registration wave.
// New registrations from these networks require manual verification instead
// of automatic payout.
export const INDONESIAN_MOBILE_REVIEW_ASNS = new Set([
  "AS4761", // Indosat / IOH
  "AS23693", // Telkomsel
  "AS18004", // Smart Telecom
  "AS7713", // Telkom
  "AS150242", // Kampung Dua Net
  "AS63859", // Sanfarizka
])

export function isIndonesianMobileReview(
  ipRisk: Pick<IpRiskResult, "country" | "asn" | "mobile">
): boolean {
  const country = (ipRisk.country || "").trim().toLowerCase()
  const isIndonesia =
    country === "indonesia" || country === "印度尼西亚" || country === "id"
  if (!isIndonesia) return false
  return (
    ipRisk.mobile ||
    INDONESIAN_MOBILE_REVIEW_ASNS.has((ipRisk.asn || "").toUpperCase())
  )
}

export function isPrivateOrLocalIp(ip: string): boolean {
  const s = (ip || "").trim().toLowerCase()
  if (!s || s === "unknown" || s === "::1" || s === "127.0.0.1") return true
  if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(s)) {
    return true
  }
  if (s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe80:")) {
    return true
  }
  return false
}

/** Pure classifier (exported for tests). */
export function classifyIpApiResponse(data: IpApiResponse): IpRiskResult {
  if (!data || data.status !== "success") {
    return unknownResult(
      `ip-api ${data?.status || "error"}: ${String(data?.message || "lookup failed").slice(0, 120)}`
    )
  }
  const proxy = data.proxy === true
  const hosting = data.hosting === true
  const mobile = data.mobile === true
  const asnRaw = String(data.as || "").trim()
  const asnMatch = asnRaw.match(/^(AS\d+)/i)
  const asn = asnMatch ? asnMatch[1].toUpperCase() : asnRaw.slice(0, 32)
  const org = String(data.org || data.isp || "")
    .trim()
    .slice(0, 160)
  const country = String(data.country || "")
    .trim()
    .slice(0, 80)
  const city = String(data.city || "")
    .trim()
    .slice(0, 80)
  const orgHosting = isKnownHostingOrg(`${asnRaw} ${org}`)
  const riskLevel: IpRiskLevel = proxy || hosting || orgHosting ? "high" : "low"
  const kind = proxy
    ? "proxy"
    : hosting
      ? "hosting"
      : orgHosting
        ? "hosting-org"
        : ""
  const detail = kind
    ? `ip-api classified IP as ${kind} ${asn} ${org}`.trim()
    : `ip-api low-risk ${asn} ${org}`.trim()
  return {
    status: "ok",
    proxy,
    hosting,
    mobile,
    asn,
    org,
    country,
    city,
    riskLevel,
    detail,
  }
}

/**
 * Look up IP risk with a short timeout and in-memory TTL cache.
 * Never throws: failures become an "unknown" result (fail-closed hold).
 */
export async function lookupIpRisk(ip: string): Promise<IpRiskResult> {
  const s = (ip || "").trim()
  if (isPrivateOrLocalIp(s)) {
    return unknownResult("private or local IP")
  }
  const now = Date.now()
  const hit = cache.get(s)
  if (hit && hit.expires > now) return hit.result

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  let result: IpRiskResult
  try {
    const res = await fetch(
      `${API_BASE}${encodeURIComponent(s)}?lang=zh-CN&fields=${FIELDS}`,
      { method: "GET", signal: controller.signal, cache: "no-store" }
    )
    if (!res.ok) {
      result = unknownResult(`ip-api HTTP ${res.status}`)
    } else {
      result = classifyIpApiResponse((await res.json()) as IpApiResponse)
    }
  } catch (err) {
    result = unknownResult(
      `ip-api unavailable: ${err instanceof Error ? err.name : "fetch error"}`
    )
  } finally {
    clearTimeout(timer)
  }

  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value
    if (oldestKey) cache.delete(oldestKey)
  }
  cache.set(s, {
    expires: now + (result.status === "ok" ? OK_TTL_MS : UNKNOWN_TTL_MS),
    result,
  })
  return result
}
