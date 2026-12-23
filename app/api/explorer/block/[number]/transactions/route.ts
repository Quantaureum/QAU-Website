import {
  apiError,
  clampLimit,
  clampOffset,
  getBlockTxsPaged,
  json,
  MAX_BLOCK_TXS_PER_REQUEST,
  pickNetwork,
} from "@/lib/explorer/api"
import { guardExplorerRequest } from "@/lib/explorer/rateLimit"
import { isValidBlockNumberParam } from "@/lib/explorer/rpc"

export const dynamic = "force-dynamic"

// GET /api/explorer/block/[number]/transactions?limit=25&offset=0
export async function GET(
  req: Request,
  { params }: { params: Promise<{ number: string }> }
) {
  const { searchParams } = new URL(req.url)
  const network = pickNetwork(searchParams)
  // Bounded page size caps both the response and the per-request upstream
  // receipt fan-out (see getBlockTxsPaged).
  const limit = clampLimit(searchParams, 25, MAX_BLOCK_TXS_PER_REQUEST)

  // Each request fans out to upstream RPC (one block fetch plus per-tx
  // receipt lookups) — keep an unauthenticated client from forcing it in a
  // loop, charging the budget by that fan-out size (1 + limit upstream
  // calls).
  const denied = guardExplorerRequest(req, 1 + limit)
  if (denied) return denied

  const { number } = await params
  if (!isValidBlockNumberParam(number)) {
    return apiError(400, "Invalid block number")
  }
  const offset = clampOffset(searchParams)
  const page = await getBlockTxsPaged(network, number, limit, offset)
  return json(page)
}
