import { getStats, json, pickNetwork } from "@/lib/explorer/api"
import { guardExplorerRequest } from "@/lib/explorer/rateLimit"

export const dynamic = "force-dynamic"

// GET /api/explorer/stats?network=mainnet|testnet
export async function GET(req: Request) {
  // getStats awaits syncIndex (indexer-paced) and issues 3 direct upstream
  // RPC calls (head block, gas price, peers) — rate-limit it like the other
  // fanout endpoints, charging those 3 units.
  const denied = guardExplorerRequest(req, 3)
  if (denied) return denied

  const { searchParams } = new URL(req.url)
  const network = pickNetwork(searchParams)
  const stats = await getStats(network)
  return json(stats)
}
