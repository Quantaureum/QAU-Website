import { expect, test } from "@playwright/test"

import { rpc } from "@/lib/explorer/rpc"

const originalFetch = globalThis.fetch

test.beforeEach(() => {
  delete (globalThis as typeof globalThis & { __qauRpcEndpoints?: unknown })
    .__qauRpcEndpoints
})

test.afterEach(() => {
  globalThis.fetch = originalFetch
})

// Regression for the run-16 low finding: a single client's within-budget
// fan-out (two concurrent 50-block requests cost 104 of the 120-unit per-IP
// window and enqueue >100 distinct keys) used to fill MAX_PENDING=64
// immediately and make other visitors' queued reads either return null on the
// full map or time out after MAX_QUEUE_WAIT_MS=10 s.
test("a within-budget fan-out does not null another visitor's queued read", async () => {
  test.setTimeout(30_000)
  globalThis.fetch = async () =>
    Response.json({ jsonrpc: "2.0", id: 1, result: "0x1" })

  // 66 distinct upstream calls (> the old 64-entry pending cap, and enough
  // queued 200 ms steps to exceed the old 10 s queue wait).
  const fanOut = Array.from({ length: 66 }, (_, i) =>
    rpc("mainnet", "eth_getBlockByNumber", [`0x${(i + 1).toString(16)}`, false])
  )
  // Another visitor's read queued behind the whole fan-out.
  const visitor = rpc("mainnet", "eth_getBalance", [
    "0x" + "1".repeat(40),
    "latest",
  ])

  const results = await Promise.all([...fanOut, visitor])
  expect(results).toHaveLength(67)
  expect(results.every((r) => r !== null)).toBe(true)
  expect(results[66]).toBe("0x1")
})
