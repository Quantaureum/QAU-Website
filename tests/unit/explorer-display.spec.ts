import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "fs"
import { tmpdir } from "os"
import { join } from "path"

import { expect, test } from "@playwright/test"

import {
  formatIndexedCount,
  indexProgressLabelKey,
  isIndexingPlaceholder,
} from "@/components/Explorer/format"

import { getStats, isIndexComplete } from "@/lib/explorer/api"

// Until the transaction index reaches genesis, every count derived from it is
// a partial count. These specs pin how the explorer presents that state: no
// bare "0" totals, a "+" suffix on non-empty lower bounds, and an index that
// is not complete is never labelled "up to date".

const TEST_INDEX_FILE = join(
  tmpdir(),
  `qau-explorer-display.spec-${process.pid}-${process.env.TEST_WORKER_INDEX ?? "0"}.json`
)

/** Production-shaped state observed on 2026-12-11 (W1 investigation). */
const PRODUCTION_WINDOW = {
  indexedUpTo: 461122,
  indexedDownTo: 452419,
  head: 461122,
  totalTx: 0,
}
const CHAIN_HEAD = 516727

const originalFetch = globalThis.fetch

function resetStores() {
  delete (globalThis as typeof globalThis & { __qauRpcEndpoints?: unknown })
    .__qauRpcEndpoints
  delete (globalThis as typeof globalThis & { __qauExplorerIndex?: unknown })
    .__qauExplorerIndex
}

/** Mock a chain whose head is `CHAIN_HEAD` and whose blocks are empty. */
function mockChain() {
  globalThis.fetch = async (_, init) => {
    const { method } = JSON.parse(String(init?.body)) as { method: string }
    if (method === "eth_blockNumber") {
      return Response.json({ result: `0x${CHAIN_HEAD.toString(16)}` })
    }
    if (method === "eth_gasPrice") {
      return Response.json({ result: "0x7" })
    }
    if (method === "net_peerCount") {
      return Response.json({ result: "0x6" })
    }
    return Response.json({
      result: {
        number: `0x${CHAIN_HEAD.toString(16)}`,
        hash: `0x${"c".repeat(64)}`,
        parentHash: `0x${"0".repeat(64)}`,
        timestamp: "0x6b1c2ff4",
        miner: `0x${"9".repeat(40)}`,
        gasLimit: "0x1c9c380",
        gasUsed: "0x0",
        transactions: [],
      },
    })
  }
}

function seedProductionWindow() {
  writeFileSync(
    TEST_INDEX_FILE,
    JSON.stringify({
      network: "mainnet",
      state: {
        ...PRODUCTION_WINDOW,
        persisted: true,
        scanning: false,
        lastError: null,
      },
      txs: [],
    })
  )
}

test.beforeEach(() => {
  process.env.EXPLORER_INDEX_FILE = TEST_INDEX_FILE
  rmSync(TEST_INDEX_FILE, { force: true })
  resetStores()
})

test.afterEach(() => {
  globalThis.fetch = originalFetch
  delete process.env.EXPLORER_INDEX_FILE
})

test("formatIndexedCount renders a placeholder instead of a bare 0 while incomplete", () => {
  expect(formatIndexedCount(0, false)).toBe("—")
  expect(formatIndexedCount(0, false)).not.toBe("0")
})

test("formatIndexedCount marks incomplete non-zero counts as lower bounds", () => {
  expect(formatIndexedCount(3, false)).toBe("3+")
})

test("formatIndexedCount renders exact totals once complete", () => {
  expect(formatIndexedCount(0, true)).toBe("0")
  expect(formatIndexedCount(1234, true)).toBe("1,234")
})

test("only a complete index is labelled up to date", () => {
  expect(indexProgressLabelKey(false)).toBe("page-explorer-scanning")
  expect(indexProgressLabelKey(true)).toBe("page-explorer-up-to-date")
})

test("the still-building notice replaces an empty list only while incomplete", () => {
  expect(isIndexingPlaceholder(0, false)).toBe(true)
  expect(isIndexingPlaceholder(0, true)).toBe(false)
  expect(isIndexingPlaceholder(4, false)).toBe(false)
})

test("an index that has not reached genesis is not complete", async () => {
  seedProductionWindow()
  resetStores()
  mockChain()
  await getStats("mainnet")
  expect(isIndexComplete("mainnet")).toBe(false)
})

test("the production window renders no total and never up to date", async () => {
  seedProductionWindow()
  resetStores()
  mockChain()
  const stats = await getStats("mainnet")
  // Seeded window [452419, 461122] against head 516727: the exact state that
  // used to display "Index progress: 2% · up to date" and "Total 0". The load
  // also runs one catch-up tick (+10 blocks), so assert a range.
  expect(stats.txIndex.complete).toBe(false)
  expect(stats.txIndex.upToDate).toBe(false)
  expect(stats.txIndex.progress).toBeGreaterThan(0.016)
  expect(stats.txIndex.progress).toBeLessThan(0.017)
  expect(stats.txIndex.indexedBlocks).toBeGreaterThanOrEqual(8704)
  expect(stats.txIndex.indexedBlocks).toBeLessThanOrEqual(8714)
  expect(stats.totalTransactions).toBe(0)

  // What the homepage now renders for these values:
  expect(
    formatIndexedCount(stats.totalTransactions, stats.txIndex.complete)
  ).toBe("—")
  expect(indexProgressLabelKey(stats.txIndex.complete)).toBe(
    "page-explorer-scanning"
  )
})

test("an index that reached genesis counts as complete", async () => {
  writeFileSync(
    TEST_INDEX_FILE,
    JSON.stringify({
      network: "mainnet",
      state: {
        indexedUpTo: CHAIN_HEAD,
        indexedDownTo: 0,
        head: CHAIN_HEAD,
        totalTx: 7,
        persisted: true,
        scanning: false,
        lastError: null,
      },
      txs: [],
    })
  )
  resetStores()
  mockChain()
  await getStats("mainnet")
  expect(isIndexComplete("mainnet")).toBe(true)
})

test("every locale defines the incomplete-state strings", () => {
  const REQUIRED = [
    "page-explorer-index-progress",
    "page-explorer-scanning",
    "page-explorer-up-to-date",
    "page-explorer-txs-empty",
    "page-explorer-blocks",
    "page-explorer-total-transactions",
  ]
  const intlDir = join(process.cwd(), "src/intl")
  const locales = readdirSync(intlDir).filter((dir) =>
    existsSync(join(intlDir, dir, "page-explorer.json"))
  )
  expect(locales).toHaveLength(25)
  for (const locale of locales) {
    const messages = JSON.parse(
      readFileSync(join(intlDir, locale, "page-explorer.json"), "utf8")
    ) as Record<string, string>
    for (const key of REQUIRED) {
      expect(messages[key], `${locale} is missing ${key}`).toBeTruthy()
    }
  }
})
