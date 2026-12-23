import { getRecentBlocks, json, pickNetwork } from "@/lib/explorer/api"
import { guardExplorerRequest } from "@/lib/explorer/rateLimit"

export const dynamic = "force-dynamic"

// GET /api/explorer/blocks?limit=10&page=1 — recent blocks, newest first
export async function GET(req: Request) {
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

  // A single request fans out to ~limit+2 upstream RPC calls (latest block,
  // gas price and one fetch per returned block) — rate-limit it like the
  // other explorer fanout endpoints, charging the budget by that fan-out
  // size so a max-size request pays ~52 units instead of one.
  const denied = guardExplorerRequest(req, limit + 2)
  if (denied) return denied

  const result = await getRecentBlocks(network, limit, page)
  return json(result)
}
