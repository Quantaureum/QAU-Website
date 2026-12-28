// src/lib/explorer/pageGuard.ts
// Per-IP guard for the explorer RSC pages. The /api/explorer routes call
// guardExplorerRequest before fanning out to upstream RPC; the force-dynamic
// pages consume the same lib/explorer helpers from unauthenticated HTML
// requests and must pay from the same per-IP budget, or a single client could
// drive ~50-call page renders with no limit. RSC pages cannot return a 429,
// so callers render the page's empty/degraded state instead of doing the RPC
// work when the budget is spent.

import { MAX_SCAN_PER_TICK } from "./indexer"
import { explorerBurstLimit, explorerRateLimit } from "./rateLimit"

import { type HeaderView } from "@/lib/security/clientIp"

// R27-LOW: syncIndex() performs one head fetch plus up to MAX_SCAN_PER_TICK
// block fetches per call. Charge the same upstream fan-out the API route
// charges (1 + MAX_SCAN_PER_TICK) so RSC pages cannot bypass the budget.
export const SYNC_INDEX_RATE_COST = 1 + MAX_SCAN_PER_TICK

/**
 * Charge `weight` upstream-call units (one unit ≈ one upstream JSON-RPC call)
 * to the client's shared explorer budget. Returns true when the request is
 * over budget and the caller must skip its upstream RPC work.
 *
 * `hdrs` is injectable so unit tests can drive the limiter without a request
 * scope; production callers omit it and the RSC `headers()` from
 * next/headers is used (loaded lazily so non-RSC importers never pull it in).
 */
export async function explorerPageRateLimited(
  weight: number,
  hdrs?: HeaderView
): Promise<boolean> {
  let headerView = hdrs
  if (!headerView) {
    const { headers } = await import("next/headers")
    headerView = await headers()
  }
  if (!explorerRateLimit(headerView, weight).allowed) return true
  // R32: RSC pages must also honour the short-window burst cap enforced on the
  // /api/explorer routes, not only the per-minute unit budget.
  return !explorerBurstLimit(headerView).allowed
}
