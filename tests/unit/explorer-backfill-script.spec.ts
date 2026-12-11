import { execFile } from "child_process"
import { existsSync, readFileSync, rmSync } from "fs"
import { createServer, type Server } from "http"
import { tmpdir } from "os"
import { join } from "path"
import { promisify } from "util"

import { expect, test } from "@playwright/test"

// spawnSync would block this worker's event loop while the in-process mock
// server needs it to answer the script's requests (mutual deadlock), so the
// script runs through async execFile.
const execFileAsync = promisify(execFile)

import {
  isIndexComplete,
  listTransactions,
  syncIndex,
  totalTxCount,
} from "@/lib/explorer/api"

// The offline backfill tool lives in .local-only/scripts (never committed), so
// this spec skips wherever it is absent. When present it proves the round trip
// the operator relies on: script output -> indexer adopts it as a complete
// index, without touching the network.

const SCRIPT = join(
  process.cwd(),
  ".local-only/scripts/explorer-index-backfill.mjs"
)
const OUT = join(tmpdir(), `qau-explorer-backfill.spec-${process.pid}.json`)

const HEAD = 19
const FROM = 0
const TX_BLOCK = 15
const TX_HASH = `0x${"f".repeat(64)}`

const originalFetch = globalThis.fetch
let server: Server | null = null
let baseUrl = ""

function blockFor(height: number) {
  const number = `0x${height.toString(16)}`
  const withTx = height === TX_BLOCK
  return {
    number,
    hash: `0x${height.toString(16).padStart(64, "0")}`,
    parentHash: `0x${Math.max(0, height - 1)
      .toString(16)
      .padStart(64, "0")}`,
    timestamp: `0x${(1_000 + height * 12).toString(16)}`,
    miner: `0x${"9".repeat(40)}`,
    gasLimit: "0x1c9c380",
    gasUsed: withTx ? "0x5208" : "0x0",
    transactions: withTx
      ? [
          {
            hash: TX_HASH,
            nonce: "0x0",
            blockHash: `0x${height.toString(16).padStart(64, "0")}`,
            blockNumber: number,
            transactionIndex: "0x0",
            from: `0x${"1".repeat(40)}`,
            to: `0x${"2".repeat(40)}`,
            value: "0x1",
            gas: "0x5208",
            gasPrice: "0x7",
            input: "0x",
          },
        ]
      : [],
  }
}

test.beforeAll(async () => {
  test.skip(!existsSync(SCRIPT), "backfill script is not present (.local-only)")
  server = createServer((req, res) => {
    let body = ""
    req.on("data", (chunk) => (body += chunk))
    req.on("end", () => {
      const batch = JSON.parse(body) as Array<{
        id: number
        method: string
        params: unknown[]
      }>
      const responses = batch.map(({ id, method, params }) => {
        if (method === "eth_chainId") {
          return { jsonrpc: "2.0", id, result: "0x684" }
        }
        if (method === "eth_blockNumber") {
          return { jsonrpc: "2.0", id, result: `0x${HEAD.toString(16)}` }
        }
        const height = Number.parseInt(String(params?.[0] ?? "0"), 16)
        return {
          jsonrpc: "2.0",
          id,
          result: blockFor(Number.isFinite(height) ? height : 0),
        }
      })
      res.setHeader("Content-Type", "application/json")
      res.end(JSON.stringify(responses))
    })
  })
  await new Promise<void>((resolve) =>
    server!.listen(0, "127.0.0.1", () => resolve())
  )
  baseUrl = `http://127.0.0.1:${(server!.address() as { port: number }).port}/`
})

test.afterAll(async () => {
  await new Promise<void>((resolve) => server?.close(() => resolve()))
  server = null
  rmSync(OUT, { force: true })
})

test.beforeEach(() => {
  rmSync(OUT, { force: true })
  // Fresh RPC/IPC state so the indexer cannot inherit state from other specs.
  delete (globalThis as typeof globalThis & { __qauRpcEndpoints?: unknown })
    .__qauRpcEndpoints
  delete (globalThis as typeof globalThis & { __qauExplorerIndex?: unknown })
    .__qauExplorerIndex
})

test.afterEach(() => {
  globalThis.fetch = originalFetch
})

test("backfill output is a snapshot the indexer adopts as complete", async () => {
  test.skip(!existsSync(SCRIPT), "backfill script is not present (.local-only)")

  // 20 blocks (one batched request) against the local mock RPC only.
  const { stdout } = await execFileAsync(
    process.execPath,
    [
      SCRIPT,
      "--from",
      String(FROM),
      "--to",
      String(HEAD),
      "--rpc",
      baseUrl,
      "--out",
      OUT,
      "--rate",
      "20",
      "--batch",
      "20",
    ],
    { timeout: 30_000, maxBuffer: 10 * 1024 * 1024 }
  )
  expect(stdout).toContain(`wrote ${OUT}`)
  expect(existsSync(OUT)).toBe(true)

  const snapshot = JSON.parse(readFileSync(OUT, "utf8")) as {
    network: string
    state: {
      indexedUpTo: number
      indexedDownTo: number
      head: number
      totalTx: number
      persisted: boolean
      scanning: boolean
      lastError: string | null
    }
    txs: Array<{
      hash: string
      blockNumber: string
      isContractCreation: boolean
    }>
  }
  expect(snapshot.network).toBe("mainnet")
  // The window starts at genesis, so the adopted index counts as complete.
  expect(snapshot.state.indexedUpTo).toBe(HEAD)
  expect(snapshot.state.indexedDownTo).toBe(0)
  expect(snapshot.state.head).toBe(HEAD)
  expect(snapshot.state.totalTx).toBe(1)
  expect(snapshot.state.persisted).toBe(true)
  expect(snapshot.state.scanning).toBe(false)
  expect(snapshot.state.lastError).toBeNull()
  expect(snapshot.txs).toHaveLength(1)
  expect(snapshot.txs[0].hash).toBe(TX_HASH)
  expect(snapshot.txs[0].blockNumber).toBe(`0x${TX_BLOCK.toString(16)}`)

  // Adopt the snapshot the same way the server process does on boot: point
  // EXPLORER_INDEX_FILE at it and let syncIndex load it. The chain is mocked
  // at the same head, so the loaded window counts as complete.
  process.env.EXPLORER_INDEX_FILE = OUT
  globalThis.fetch = async (_, init) => {
    const { method } = JSON.parse(String(init?.body)) as { method: string }
    if (method === "eth_blockNumber") {
      return Response.json({ result: `0x${HEAD.toString(16)}` })
    }
    return Response.json({ result: { transactions: [] } })
  }
  try {
    await syncIndex("mainnet")
    expect(isIndexComplete("mainnet")).toBe(true)
    expect(totalTxCount("mainnet")).toBe(1)
    const { txs } = listTransactions(10, 1, "mainnet")
    expect(txs).toHaveLength(1)
    expect(txs[0].hash).toBe(TX_HASH)
  } finally {
    delete process.env.EXPLORER_INDEX_FILE
  }
})

test("the script refuses a snapshot for a foreign chain id", async () => {
  test.skip(!existsSync(SCRIPT), "backfill script is not present (.local-only)")

  // Replace the mock's chain id via a dedicated bad-rpc server.
  const bad = createServer((req, res) => {
    let body = ""
    req.on("data", (chunk) => (body += chunk))
    req.on("end", () => {
      const batch = JSON.parse(body) as Array<{ id: number; method: string }>
      res.setHeader("Content-Type", "application/json")
      res.end(
        JSON.stringify(
          batch.map(({ id }) => ({ jsonrpc: "2.0", id, result: "0x1" }))
        )
      )
    })
  })
  await new Promise<void>((resolve) =>
    bad.listen(0, "127.0.0.1", () => resolve())
  )
  const badUrl = `http://127.0.0.1:${(bad.address() as { port: number }).port}/`
  try {
    let failed: { stderr?: string } | null = null
    try {
      await execFileAsync(
        process.execPath,
        [
          SCRIPT,
          "--from",
          "0",
          "--to",
          "1",
          "--rpc",
          badUrl,
          "--out",
          OUT,
          "--rate",
          "20",
        ],
        { timeout: 30_000 }
      )
    } catch (error) {
      failed = error as { stderr?: string }
    }
    expect(failed, "the script must refuse a foreign chain").not.toBeNull()
    expect(failed?.stderr ?? "").toContain("refusing to write a snapshot")
    expect(existsSync(OUT)).toBe(false)
  } finally {
    await new Promise<void>((resolve) => bad.close(() => resolve()))
  }
})
