import {
  clampLimit,
  clampPage,
  indexState,
  json,
  listTransactions,
  pickNetwork,
  syncIndex,
} from "@/lib/explorer/api"
import { MAX_SCAN_PER_TICK } from "@/lib/explorer/indexer"
import { guardExplorerRequest } from "@/lib/explorer/rateLimit"

export const dynamic = "force-dynamic"

// GET /api/explorer/transactions?limit=10&page=1
export async function GET(req: Request) {
  // This endpoint triggers upstream RPC scanning work (syncIndex: one head
  // lookup plus up to MAX_SCAN_PER_TICK block fetches; the list query itself
  // is in-memory) — keep an unauthenticated client from forcing it in a loop,
  // charging the budget by that worst-case upstream-call count.
  const denied = guardExplorerRequest(req, 1 + MAX_SCAN_PER_TICK)
  if (denied) return denied

  const { searchParams } = new URL(req.url)
  const network = pickNetwork(searchParams)
  await syncIndex(network)
  const limit = clampLimit(searchParams, 10, 50)
  const page = clampPage(searchParams)
  const result = listTransactions(limit, page, network)
  const state = indexState(network)
  return json({
    ...result,
    index: {
      indexedDownTo: state.indexedDownTo,
      indexedUpTo: state.indexedUpTo,
      head: state.head,
      complete: state.indexedDownTo === 0,
      upToDate: state.indexedUpTo >= state.head,
      scanning: state.scanning,
      totalTx: state.totalTx,
      indexedBlocks: state.indexedUpTo - state.indexedDownTo + 1,
      progress:
        state.head > 0
          ? Number(
              (
                (state.indexedUpTo - state.indexedDownTo + 1) /
                (state.head + 1)
              ).toFixed(6)
            )
          : 0,
      persisted: state.persisted,
      lastError: state.lastError,
    },
  })
}
