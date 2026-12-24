import { getStats, json, pickNetwork } from "@/lib/explorer/api"
import { MAX_SCAN_PER_TICK } from "@/lib/explorer/indexer"
import { guardExplorerRequest } from "@/lib/explorer/rateLimit"

export const dynamic = "force-dynamic"

// GET /api/explorer/stats?network=mainnet|testnet
export async function GET(req: Request) {
  // getStats awaits syncIndex (one head lookup plus up to MAX_SCAN_PER_TICK
  // block fetches) and issues 3 direct upstream RPC calls (head block, gas
  // price, peers) — charge the full worst-case upstream-call count like the
  // other fanout endpoints.
  const denied = guardExplorerRequest(req, 3 + 1 + MAX_SCAN_PER_TICK)
  if (denied) return denied

  const { searchParams } = new URL(req.url)
  const network = pickNetwork(searchParams)
  const stats = await getStats(network)
  return json(stats)
}
