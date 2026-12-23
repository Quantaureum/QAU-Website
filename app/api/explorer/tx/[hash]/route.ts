import { apiError, getTxDetail, json, pickNetwork } from "@/lib/explorer/api"
import { guardExplorerRequest } from "@/lib/explorer/rateLimit"

export const dynamic = "force-dynamic"

// GET /api/explorer/tx/[hash]
export async function GET(
  req: Request,
  { params }: { params: Promise<{ hash: string }> }
) {
  const denied = guardExplorerRequest(req)
  if (denied) return denied

  const { searchParams } = new URL(req.url)
  const network = pickNetwork(searchParams)
  const { hash } = await params
  const tx = await getTxDetail(network, hash)
  if (!tx) return apiError(404, "Transaction not found")
  return json(tx)
}
