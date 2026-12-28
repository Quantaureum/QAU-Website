/**
 * Per-client rate limit for the explorer endpoints that can trigger upstream
 * RPC work (the ones that await syncIndex). In-memory fixed window keyed on
 * the trusted client IP — enough for a single-instance deployment; with more
 * than one instance the effective budget multiplies per replica, which is
 * acceptable for a public read-only API (the underlying indexer also paces
 * itself: SCAN_INTERVAL_MS + MAX_SCAN_PER_TICK in src/lib/explorer/indexer.ts).
 *
 * The budget is charged in upstream-call units, not requests: callers pass a
 * weight equal to the number of upstream JSON-RPC calls the request triggers
 * (a blocks?limit=50 render fans out to ~52 calls, a single-call endpoint
 * costs 1). Weighted charging keeps one client's fan-out requests from
 * monopolizing the shared serialized RPC queue in src/lib/explorer/rpc.ts
 * (200 ms pacing → ~300 calls/min process-wide) while staying inside a
 * request-count limit.
 */

import { type HeaderView, trustedClientIp } from "@/lib/security/clientIp"

const WINDOW_MS = 60_000
/**
 * Upstream-call units one client may trigger per window. Calibrated against
 * the ~300 calls/min process-wide drain of the shared RPC queue: a single
 * client is capped well below the global budget, and light single-call
 * requests keep a generous per-minute allowance.
 */
export const MAX_UNITS_PER_WINDOW = 120
/** Upper bound on tracked clients so an anonymous flood cannot grow memory. */
export const MAX_TRACKED_CLIENTS = 10_000

type Bucket = { count: number; windowStart: number }

// Survives HMR / route re-evaluation within the same server process, like the
// explorer index itself.
const globalStore = globalThis as unknown as {
  __qauExplorerRateLimit?: Map<string, Bucket>
}
const buckets: Map<string, Bucket> =
  globalStore.__qauExplorerRateLimit ?? new Map()
globalStore.__qauExplorerRateLimit = buckets

/** Mark a bucket as most recently used (Map insertion order = recency). */
function touch(client: string, bucket: Bucket): void {
  buckets.delete(client)
  buckets.set(client, bucket)
}

/**
 * Drop exactly one tracked bucket, never the caller's own. Eviction order:
 * single-hit buckets first (flood noise — a legitimate client rarely stops at
 * exactly one tracked request), then strict LRU. The table is never cleared
 * wholesale, so a flood of fresh client IPs cannot reset the budgets of
 * clients that are already being tracked.
 */
function evictOneBucket(protect: string): void {
  for (const [key, entry] of buckets) {
    if (key !== protect && entry.count === 1) {
      buckets.delete(key)
      return
    }
  }
  for (const key of buckets.keys()) {
    if (key !== protect) {
      buckets.delete(key)
      return
    }
  }
}

export function explorerRateLimit(
  headers: HeaderView,
  weight = 1
): {
  allowed: boolean
  retryAfter: number
} {
  const now = Date.now()
  const client = trustedClientIp(headers)
  // Charge at least one unit and never more than a whole window's budget, so
  // an over-budget fan-out stays reachable (once per fresh window) instead of
  // being permanently impossible for that client.
  const cost = Math.min(
    Math.max(1, Math.floor(weight) || 1),
    MAX_UNITS_PER_WINDOW
  )
  const entry = buckets.get(client)

  if (!entry || now - entry.windowStart >= WINDOW_MS) {
    if (buckets.size >= MAX_TRACKED_CLIENTS) {
      // Shed expired windows first: those fixed windows have already rolled
      // over, so dropping them never grants anyone extra requests.
      for (const [key, stale] of buckets) {
        if (now - stale.windowStart >= WINDOW_MS) buckets.delete(key)
      }
    }
    touch(client, { count: cost, windowStart: now })
    while (buckets.size > MAX_TRACKED_CLIENTS) evictOneBucket(client)
    return { allowed: true, retryAfter: 0 }
  }

  if (entry.count + cost > MAX_UNITS_PER_WINDOW) {
    // Rejections still refresh recency: a denied client that keeps retrying
    // must not drift to the LRU tail, or eviction pressure (>=
    // MAX_TRACKED_CLIENTS tracked clients) would drop its bucket and reset
    // its already-spent budget.
    touch(client, entry)
    return {
      allowed: false,
      retryAfter: Math.max(
        1,
        Math.ceil((entry.windowStart + WINDOW_MS - now) / 1000)
      ),
    }
  }

  entry.count += cost
  touch(client, entry)
  return { allowed: true, retryAfter: 0 }
}

/**
 * Convenience guard: returns a 429 Response when the caller is over budget.
 * `weight` is the request's upstream-call cost (see explorerRateLimit).
 */
/**
 * Short-window request burst cap. Bounding request *starts* per 5 seconds
 * limits how many fan-outs one client can launch at once; together with the
 * global pending map being larger than one client's per-minute upstream budget
 * (src/lib/explorer/rpc.ts MAX_PENDING), this keeps a single client from
 * filling the shared queue and nulling other visitors' reads.
 */
const BURST_WINDOW_MS = 5_000
const MAX_REQUESTS_PER_BURST = 12

type BurstBucket = { count: number; windowStart: number }
const burstGlobalStore = globalThis as unknown as {
  __qauExplorerBurstLimit?: Map<string, BurstBucket>
}
const burstBuckets: Map<string, BurstBucket> =
  burstGlobalStore.__qauExplorerBurstLimit ?? new Map()
burstGlobalStore.__qauExplorerBurstLimit = burstBuckets

export function explorerBurstLimit(headers: HeaderView): {
  allowed: boolean
  retryAfter: number
} {
  const now = Date.now()
  const client = trustedClientIp(headers)
  const entry = burstBuckets.get(client)
  if (!entry || now - entry.windowStart >= BURST_WINDOW_MS) {
    if (burstBuckets.size >= MAX_TRACKED_CLIENTS) {
      for (const [key, stale] of burstBuckets) {
        if (now - stale.windowStart >= BURST_WINDOW_MS) burstBuckets.delete(key)
      }
    }
    burstBuckets.delete(client)
    burstBuckets.set(client, { count: 1, windowStart: now })
    while (burstBuckets.size > MAX_TRACKED_CLIENTS) {
      const oldest = burstBuckets.keys().next().value
      if (oldest === undefined || oldest === client) break
      burstBuckets.delete(oldest)
    }
    return { allowed: true, retryAfter: 0 }
  }
  if (entry.count >= MAX_REQUESTS_PER_BURST) {
    burstBuckets.delete(client)
    burstBuckets.set(client, entry)
    return {
      allowed: false,
      retryAfter: Math.max(
        1,
        Math.ceil((entry.windowStart + BURST_WINDOW_MS - now) / 1000)
      ),
    }
  }
  entry.count++
  burstBuckets.delete(client)
  burstBuckets.set(client, entry)
  return { allowed: true, retryAfter: 0 }
}

export function guardExplorerRequest(
  req: Request,
  weight = 1
): Response | null {
  const verdict = explorerRateLimit(req.headers, weight)
  if (!verdict.allowed) {
    return Response.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(verdict.retryAfter) } }
    )
  }
  const burst = explorerBurstLimit(req.headers)
  if (!burst.allowed) {
    return Response.json(
      { error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(burst.retryAfter) } }
    )
  }
  return null
}
