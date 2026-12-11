import { expect, test } from "@playwright/test"

import {
  BACKGROUND_INDEX_DEFAULTS,
  resolveBackgroundIndexConfig,
  startBackgroundIndex,
} from "@/lib/explorer/backgroundIndex"
import { MAX_SCAN_PER_TICK } from "@/lib/explorer/indexer"

// The background driver keeps the transaction index moving without visitor
// traffic. It must be production-only by default, switchable from the
// environment, gentle on the public RPC, and never keep the Node process
// alive.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const loopConfig = (
  overrides?: Partial<Parameters<typeof startBackgroundIndex>[0]>
) => ({
  enabled: true,
  network: "mainnet" as const,
  intervalMs: 5,
  blocksPerTick: 1,
  backoffMs: 80,
  ...overrides,
})

test.afterEach(() => {
  // A leaking driver would keep ticking into unrelated specs.
  ;(
    globalThis as unknown as {
      __qauExplorerBackgroundIndex?: { stop: () => void }
    }
  ).__qauExplorerBackgroundIndex?.stop()
})

test("the driver is enabled for production servers only", () => {
  expect(
    resolveBackgroundIndexConfig({
      NODE_ENV: "production",
      NEXT_PHASE: "phase-production-server",
    }).enabled
  ).toBe(true)

  // Never during the build phase.
  expect(
    resolveBackgroundIndexConfig({
      NODE_ENV: "production",
      NEXT_PHASE: "phase-production-build",
    }).enabled
  ).toBe(false)

  // Never in development unless explicitly forced on.
  expect(
    resolveBackgroundIndexConfig({ NODE_ENV: "development" }).enabled
  ).toBe(false)
  expect(
    resolveBackgroundIndexConfig({
      NODE_ENV: "development",
      EXPLORER_BACKGROUND_INDEX: "on",
    }).enabled
  ).toBe(true)

  // An explicit off wins over production.
  expect(
    resolveBackgroundIndexConfig({
      NODE_ENV: "production",
      NEXT_PHASE: "phase-production-server",
      EXPLORER_BACKGROUND_INDEX: "off",
    }).enabled
  ).toBe(false)
})

test("defaults are the conservative 10 blocks every 10 seconds", () => {
  const config = resolveBackgroundIndexConfig({
    NODE_ENV: "production",
    NEXT_PHASE: "phase-production-server",
  })
  expect(config.intervalMs).toBe(BACKGROUND_INDEX_DEFAULTS.intervalMs)
  expect(config.blocksPerTick).toBe(BACKGROUND_INDEX_DEFAULTS.blocksPerTick)
  expect(config.blocksPerTick).toBeLessThanOrEqual(MAX_SCAN_PER_TICK)
})

test("rate knobs are clamped and invalid values fall back to defaults", () => {
  const config = resolveBackgroundIndexConfig({
    EXPLORER_BACKGROUND_INDEX_INTERVAL_MS: "50",
    EXPLORER_BACKGROUND_INDEX_BLOCKS_PER_TICK: "1000",
    EXPLORER_BACKGROUND_INDEX_BACKOFF_MS: "not-a-number",
  })
  // Intervals below 1s would fight the scan guard; budgets never exceed the
  // request-path budget; junk values fall back.
  expect(config.intervalMs).toBe(1_000)
  expect(config.blocksPerTick).toBe(MAX_SCAN_PER_TICK)
  expect(config.backoffMs).toBe(BACKGROUND_INDEX_DEFAULTS.backoffMs)
})

test("drives ticks on the configured interval without any external caller", async () => {
  let ticks = 0
  const handle = startBackgroundIndex(loopConfig(), {
    tick: async () => {
      ticks++
      return false
    },
  })
  expect(handle).not.toBeNull()
  try {
    // Generous windows: timer resolution and parallel workers make exact
    // counts flaky, so assert the trend (ticks advance, then stop).
    await sleep(60)
    expect(ticks).toBeGreaterThanOrEqual(1)
  } finally {
    handle?.stop()
  }
  const afterStop = ticks
  await sleep(30)
  expect(ticks).toBe(afterStop)
  await sleep(60)
  expect(ticks).toBe(afterStop)
})

test("a failed tick is retried after the backoff, not the regular interval", async () => {
  const scheduledDelays: number[] = []
  const realSetTimeout = globalThis.setTimeout
  globalThis.setTimeout = ((fn: () => void, ms?: number) => {
    scheduledDelays.push(ms ?? 0)
    return realSetTimeout(fn, ms)
  }) as unknown as typeof setTimeout
  let calls = 0
  const handle = startBackgroundIndex(loopConfig(), {
    tick: async () => {
      calls++
      return true
    },
  })
  try {
    await sleep(30)
    // The spy sees every timer in the worker, including this test's own
    // sleep(30). Judge only the delays the driver can schedule: the interval
    // must be used exactly once (the initial tick), and the backoff must be
    // scheduled for the retry after the failure.
    expect(calls).toBeLessThanOrEqual(1)
    expect(
      scheduledDelays.filter((d) => d === loopConfig().intervalMs)
    ).toHaveLength(1)
    expect(scheduledDelays).toContain(loopConfig().backoffMs)
  } finally {
    handle?.stop()
    globalThis.setTimeout = realSetTimeout
  }
})

test("starting twice returns the same handle; stop allows a fresh start", () => {
  const config = loopConfig({ intervalMs: 1_000, backoffMs: 1_000 })
  const first = startBackgroundIndex(config, { tick: async () => false })
  const second = startBackgroundIndex(config, { tick: async () => false })
  expect(first).not.toBeNull()
  expect(second).toBe(first)
  first?.stop()
  const third = startBackgroundIndex(config, { tick: async () => false })
  expect(third).not.toBeNull()
  expect(third).not.toBe(first)
  third?.stop()
})

test("a disabled config starts nothing", () => {
  expect(
    startBackgroundIndex(loopConfig({ enabled: false }), {
      tick: async () => false,
    })
  ).toBeNull()
})

test("the driver never keeps the node process alive", () => {
  const unrefCalls: number[] = []
  const realSetTimeout = globalThis.setTimeout
  globalThis.setTimeout = ((fn: () => void, ms?: number) => {
    const handle = realSetTimeout(fn, ms) as unknown as {
      unref?: () => void
      hasRef?: () => boolean
    }
    const originalUnref = handle.unref?.bind(handle)
    if (originalUnref) {
      handle.unref = () => {
        unrefCalls.push(ms ?? 0)
        return originalUnref()
      }
    }
    return handle
  }) as unknown as typeof setTimeout
  const handle = startBackgroundIndex(loopConfig({ intervalMs: 1_000 }), {
    tick: async () => false,
  })
  try {
    expect(unrefCalls).toEqual([1_000])
  } finally {
    handle?.stop()
    globalThis.setTimeout = realSetTimeout
  }
})
