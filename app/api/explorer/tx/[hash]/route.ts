import { apiError, getTxDetail, json, pickNetwork } from "@/lib/explorer/api"
import { guardExplorerRequest } from "@/lib/explorer/rateLimit"

export const dynamic = "force-dynamic"

// GET /api/explorer/tx/[hash]
export async function GET(
  req: Request,
  { params }: { params: Promise<{ hash: string }> }
) {
  // getTxDetail costs up to 3 upstream calls (tx + receipt + block
  // timestamp) — charge that fan-out size to the per-IP budget.
  const denied = guardExplorerRequest(req, 3)
  if (denied) return denied

  const { searchParams } = new URL(req.url)
  const network = pickNetwork(searchParams)
  const { hash } = await params
  const tx = await getTxDetail(network, hash)
  if (!tx) return apiError(404, "Transaction not found")
  return json(tx)
}
