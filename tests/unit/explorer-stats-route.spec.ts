import { rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { expect, test } from "@playwright/test"

import { GET } from "../../app/api/explorer/stats/route"
import { MAX_SCAN_PER_TICK } from "../../src/lib/explorer/indexer"
import { MAX_UNITS_PER_WINDOW } from "../../src/lib/explorer/rateLimit"

const originalFetch = globalThis.fetch

const TEST_INDEX_FILE = join(
  tmpdir(),
  `qau-explorer-index.stats-spec-${process.pid}.json`
)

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
    difficulty: "0x0",
    transactions: [] as string[],
  }
}

function mockChain(head: number): string[] {
  const calls: string[] = []
  globalThis.fetch = async (_, init) => {
    const { method, params } = JSON.parse(String(init?.body)) as {
      method: string
      params: unknown[]
    }
    calls.push(method)
    if (method === "eth_blockNumber") {
      return Response.json({ result: `0x${head.toString(16)}` })
    }
    if (method === "eth_gasPrice") {
      return Response.json({ result: "0x1" })
    }
    if (method === "net_peerCount") {
      return Response.json({ result: "0x2" })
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
  process.env.EXPLORER_INDEX_FILE = TEST_INDEX_FILE
  rmSync(TEST_INDEX_FILE, { force: true })
  delete (globalThis as typeof globalThis & { __qauRpcEndpoints?: unknown })
    .__qauRpcEndpoints
  delete (globalThis as typeof globalThis & { __qauExplorerIndex?: unknown })
    .__qauExplorerIndex
  ;(
    globalThis as unknown as { __qauExplorerRateLimit?: Map<string, unknown> }
  ).__qauExplorerRateLimit?.clear()
})

test.afterEach(() => {
  globalThis.fetch = originalFetch
  delete process.env.EXPLORER_INDEX_FILE
})

test("charges the stats route by the worst-case syncIndex fan-out", async () => {
  const calls = mockChain(100)
  const weight = 3 + 1 + MAX_SCAN_PER_TICK
  const expectedAllowed = Math.floor(MAX_UNITS_PER_WINDOW / weight)

  let deniedAt = -1
  let last: Response | null = null
  for (let i = 0; i <= expectedAllowed; i++) {
    last = await GET(new Request("http://x/api/explorer/stats"))
    if (last.status === 429) {
      deniedAt = i
      break
    }
  }
  // Served requests stop at the weighted budget — the route must not keep
  // triggering syncIndex plus its three direct RPC lookups past it.
  expect(deniedAt).toBe(expectedAllowed)
  expect(last).not.toBeNull()
  expect(last!.status).toBe(429)
  expect(Number(last!.headers.get("retry-after"))).toBeGreaterThan(0)

  const callsAtDenial = calls.length
  const denied = await GET(new Request("http://x/api/explorer/stats"))
  expect(denied.status).toBe(429)
  expect(calls.length).toBe(callsAtDenial)
})

test("a single stats request stays within the charged upstream-call budget", async () => {
  const calls = mockChain(100)
  const res = await GET(new Request("http://x/api/explorer/stats"))
  expect(res.status).toBe(200)
  expect(calls.length).toBeLessThanOrEqual(3 + 1 + MAX_SCAN_PER_TICK)
})
