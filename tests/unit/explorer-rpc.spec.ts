import { expect, test } from "@playwright/test"

import { getBlockByNumberOrTag } from "@/lib/explorer/api"
import {
  fetchBlockNumber,
  intToHex,
  isValidBlockNumberParam,
  normalizeBlockNumberParam,
  rpc,
} from "@/lib/explorer/rpc"

const originalFetch = globalThis.fetch

test.beforeEach(() => {
  delete (globalThis as typeof globalThis & { __qauRpcEndpoints?: unknown })
    .__qauRpcEndpoints
})

test.afterEach(() => {
  globalThis.fetch = originalFetch
})

test("coalesces concurrent identical reads and caches successful results", async () => {
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    await new Promise((resolve) => setTimeout(resolve, 10))
    return Response.json({ jsonrpc: "2.0", id: 1, result: "0x12" })
  }
  const results = await Promise.all(
    Array.from({ length: 30 }, () =>
      rpc("mainnet", "eth_getBalance", ["dedup", "latest"])
    )
  )
  expect(results).toEqual(Array(30).fill("0x12"))
  expect(await rpc("mainnet", "eth_getBalance", ["dedup", "latest"])).toBe(
    "0x12"
  )
  expect(calls).toBe(1)
})

test("paces distinct reads instead of issuing a burst", async () => {
  const starts: number[] = []
  globalThis.fetch = async () => {
    starts.push(Date.now())
    return Response.json({ result: "0x1" })
  }
  await Promise.all(
    Array.from({ length: 5 }, (_, i) =>
      rpc("mainnet", "eth_getBalance", [`pace-${i}`, "latest"])
    )
  )
  expect(starts).toHaveLength(5)
  expect(starts[4] - starts[0]).toBeGreaterThanOrEqual(700)
})

test("does not report genesis when the head request fails", async () => {
  globalThis.fetch = async () =>
    Response.json({ error: { code: -32603, message: "unavailable" } })
  expect(await fetchBlockNumber("mainnet")).toBeNull()
})

test("opens an endpoint cooldown on a rate limit and suppresses queued calls", async () => {
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    return Response.json({
      error: { code: -32003, message: "rate limit exceeded" },
    })
  }
  const results = await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      rpc("mainnet", "eth_getBalance", [`limited-${i}`, "latest"])
    )
  )
  expect(results).toEqual(Array(10).fill(null))
  expect(calls).toBe(1)
  expect(await rpc("mainnet", "net_peerCount")).toBeNull()
  expect(calls).toBe(1)
})

test("invalid-params errors do not trip the shared endpoint cooldown", async () => {
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    return Response.json({
      error: { code: -32602, message: "invalid argument 0: bad hex" },
    })
  }
  expect(
    await rpc("mainnet", "eth_getBlockByNumber", ["0xzz", false])
  ).toBeNull()
  expect(await rpc("mainnet", "eth_blockNumber", [])).toBeNull()
  // Both calls reached the upstream: one bad parameter must not block others.
  expect(calls).toBe(2)
})

test("block numbers are bounded and normalized without Number overflow", () => {
  expect(normalizeBlockNumberParam("10")).toBe("0xa")
  expect(normalizeBlockNumberParam("0x0A")).toBe("0xa")
  expect(isValidBlockNumberParam("0x" + "f".repeat(16))).toBe(true)
  expect(isValidBlockNumberParam("0x" + "f".repeat(17))).toBe(false)
  expect(isValidBlockNumberParam("9".repeat(21))).toBe(false)
  expect(isValidBlockNumberParam("1".repeat(40))).toBe(false)
  expect(isValidBlockNumberParam("abc")).toBe(false)
  expect(isValidBlockNumberParam("0x" + "f".repeat(64))).toBe(false)
  expect(() => intToHex(Number.POSITIVE_INFINITY)).toThrow(RangeError)
})

test("block hash lookups use eth_getBlockByHash instead of invalid params", async () => {
  const methods: string[] = []
  globalThis.fetch = async (_, init) => {
    const body = JSON.parse(String(init?.body)) as {
      method: string
      params: unknown[]
    }
    methods.push(body.method)
    if (body.method === "eth_getBlockByHash") {
      expect(body.params[0]).toBe("0x" + "a".repeat(64))
      return Response.json({
        result: {
          number: "0x1",
          hash: "0x" + "a".repeat(64),
          parentHash: "0x" + "0".repeat(64),
          timestamp: "0x1",
          miner: "0x" + "1".repeat(40),
          gasLimit: "0x1",
          gasUsed: "0x0",
          transactions: [],
        },
      })
    }
    return Response.json({ error: { code: -32602, message: "bad params" } })
  }
  const block = await getBlockByNumberOrTag(
    "mainnet",
    "0x" + "a".repeat(64),
    false
  )
  expect(block).not.toBeNull()
  expect(methods).toEqual(["eth_getBlockByHash"])
})
