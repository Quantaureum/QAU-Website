import { getRecentBlocks, json, pickNetwork } from "@/lib/explorer/api"
import { guardExplorerRequest } from "@/lib/explorer/rateLimit"

export const dynamic = "force-dynamic"

// GET /api/explorer/blocks?limit=10&page=1 — recent blocks, newest first
export async function GET(req: Request) {
  // A single request fans out to ~limit+2 upstream RPC calls (latest block,
  // gas price and one fetch per returned block) — rate-limit it like the
  // other explorer fanout endpoints.
  const denied = guardExplorerRequest(req)
  if (denied) return denied

  const { searchParams } = new URL(req.url)
  const network = pickNetwork(searchParams)
  const limitRaw = Number(searchParams.get("limit") ?? 10)
  const limit =
    Number.isFinite(limitRaw) && limitRaw >= 1
      ? Math.min(Math.floor(limitRaw), 50)
      : 10
  const pageRaw = Number(searchParams.get("page") ?? 1)
  const page =
    Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1
  const result = await getRecentBlocks(network, limit, page)
  return json(result)
}
