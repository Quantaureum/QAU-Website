import { expect, test } from "@playwright/test"

import { GET } from "../../app/api/explorer/blocks/route"

const originalFetch = globalThis.fetch

function blockBody(height: number) {
  const number = `0x${height.toString(16)}`
  return {
    number,
    hash: `0x${height.toString(16).padStart(64, "0")}`,
    parentHash: `0x${"0".repeat(64)}`,
    timestamp: "0x18cc2f10",
    miner: "0x" + "9".repeat(40),
    gasLimit: "0x1c9c380",
    gasUsed: "0x0",
    transactions: [] as string[],
  }
}

/**
 * Mock the RPC endpoint for a chain whose head is `head`, recording the
 * upstream methods called by the route.
 */
function mockChain(head: number): string[] {
  const calls: string[] = []
  globalThis.fetch = async (_, init) => {
    const { method, params } = JSON.parse(String(init?.body)) as {
      method: string
      params: unknown[]
    }
    calls.push(method)
    if (method === "eth_gasPrice") {
      return Response.json({ result: "0x1" })
    }
    if (method === "eth_getBlockByNumber") {
      const tag = String(params[0])
      const height = tag === "latest" ? head : Number.parseInt(tag, 16)
      return Response.json({ result: blockBody(height) })
    }
    throw new Error(`unexpected upstream method: ${method}`)
  }
  return calls
}

test.beforeEach(() => {
  // Fresh RPC cache and rate-limit buckets per test so budgets from other
  // specs in the same worker do not leak into this one.
  delete (globalThis as typeof globalThis & { __qauRpcEndpoints?: unknown })
    .__qauRpcEndpoints
  ;(
    globalThis as unknown as { __qauExplorerRateLimit?: Map<string, unknown> }
  ).__qauExplorerRateLimit?.clear()
})

test.afterEach(() => {
  globalThis.fetch = originalFetch
})

test("serves recent blocks", async () => {
  mockChain(100)
  const res = await GET(new Request("http://x/api/explorer/blocks?limit=10"))
  expect(res.status).toBe(200)
  const body = (await res.json()) as { blocks: unknown[]; limit: number }
  expect(body.blocks).toHaveLength(10)
  expect(body.limit).toBe(10)
})

test("rate limits the blocks fan-out and stops upstream work once denied", async () => {
  const calls = mockChain(100)

  // Drain the per-client window. The route fans out to ~limit+2 upstream
  // RPC calls per request, so it must sit behind the shared explorer guard.
  let last: Response | null = null
  let deniedAt = -1
  for (let i = 0; i < 70; i++) {
    last = await GET(new Request("http://x/api/explorer/blocks"))
    if (last.status === 429) {
      deniedAt = i
      break
    }
  }
  expect(deniedAt).toBeGreaterThan(0)
  expect(last).not.toBeNull()
  expect(last!.status).toBe(429)
  expect(Number(last!.headers.get("retry-after"))).toBeGreaterThan(0)
  const err = (await last!.json()) as { error: string }
  expect(err.error).toBe("rate_limited")

  // Once over budget the handler must not trigger any further RPC fan-out.
  const callsAtDenial = calls.length
  for (let i = 0; i < 3; i++) {
    const denied = await GET(new Request("http://x/api/explorer/blocks"))
    expect(denied.status).toBe(429)
  }
  expect(calls.length).toBe(callsAtDenial)
})
