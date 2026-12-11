// src/lib/explorer/backgroundIndex.ts
// Request-independent driver for the transaction index.
//
// syncIndex only advances when something calls it, so on a quiet site the
// index never catches up with the chain head. This driver calls it on a fixed
// interval while the server runs. All RPC traffic still flows through the
// single-flight scan and the paced RPC client (src/lib/explorer/rpc.ts), so
// the driver only decides how much of the existing ~5 req/s process ceiling
// is used when nobody else is calling.

import { MAX_SCAN_PER_TICK, syncIndex } from "./indexer"
import type { RpcNetwork } from "./rpc"

export const BACKGROUND_INDEX_ENV = {
  /** "off"/"0"/"false" disables; "on"/"1"/"true" forces it on in any runtime. */
  enabled: "EXPLORER_BACKGROUND_INDEX",
  /** Delay between ticks in ms (clamped to >= 1s so scans cannot pile up). */
  intervalMs: "EXPLORER_BACKGROUND_INDEX_INTERVAL_MS",
  /** Blocks per tick, capped at the request-path budget (MAX_SCAN_PER_TICK). */
  blocksPerTick: "EXPLORER_BACKGROUND_INDEX_BLOCKS_PER_TICK",
  /** Extra delay after a failed tick before the next attempt. */
  backoffMs: "EXPLORER_BACKGROUND_INDEX_BACKOFF_MS",
} as const

export const BACKGROUND_INDEX_DEFAULTS = {
  /**
   * 10 blocks every 10 s = ~1 block/s on average. That is ample for the
   * mainnet head growth (~1 block per 18 s) and ~1% of the public RPC node's
   * default per-IP limit (100 req/s, burst 50; rpc/ratelimit.go in the chain
   * repo). Catching up ~508k blocks at this rate takes ~6 days of continuous
   * running.
   */
  intervalMs: 10_000,
  blocksPerTick: 10,
  backoffMs: 60_000,
  /** The RSC explorer only serves mainnet; testnet has no transport by default. */
  network: "mainnet" as RpcNetwork,
  minIntervalMs: 1_000,
  maxIntervalMs: 3_600_000,
} as const

export interface BackgroundIndexConfig {
  enabled: boolean
  network: RpcNetwork
  intervalMs: number
  blocksPerTick: number
  backoffMs: number
}

export interface BackgroundIndexHandle {
  stop: () => void
}

export interface BackgroundIndexDeps {
  /**
   * One scan tick; resolves to true when it failed (the next attempt is then
   * delayed by the backoff instead of the regular interval). Defaults to a
   * syncIndex call with the configured block budget.
   */
  tick?: () => Promise<boolean>
}

function readPositiveInt(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  if (value === undefined || value.trim() === "") return fallback
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, Math.floor(parsed)))
}

/** Resolve the driver configuration from the environment (pure, testable). */
export function resolveBackgroundIndexConfig(
  env: Record<string, string | undefined> = process.env
): BackgroundIndexConfig {
  const flag = env[BACKGROUND_INDEX_ENV.enabled]?.trim().toLowerCase()
  const explicitOff =
    flag === "off" || flag === "0" || flag === "false" || flag === "no"
  const explicitOn =
    flag === "on" || flag === "1" || flag === "true" || flag === "yes"
  // Production servers only, and never during `next build` (NEXT_PHASE marks
  // the build): a build process has no RPC contract and must exit cleanly.
  const productionServer =
    env.NODE_ENV === "production" && env.NEXT_PHASE !== "phase-production-build"
  return {
    enabled: explicitOff ? false : explicitOn ? true : productionServer,
    network: BACKGROUND_INDEX_DEFAULTS.network,
    intervalMs: readPositiveInt(
      env[BACKGROUND_INDEX_ENV.intervalMs],
      BACKGROUND_INDEX_DEFAULTS.intervalMs,
      BACKGROUND_INDEX_DEFAULTS.minIntervalMs,
      BACKGROUND_INDEX_DEFAULTS.maxIntervalMs
    ),
    blocksPerTick: readPositiveInt(
      env[BACKGROUND_INDEX_ENV.blocksPerTick],
      BACKGROUND_INDEX_DEFAULTS.blocksPerTick,
      1,
      MAX_SCAN_PER_TICK
    ),
    backoffMs: readPositiveInt(
      env[BACKGROUND_INDEX_ENV.backoffMs],
      BACKGROUND_INDEX_DEFAULTS.backoffMs,
      BACKGROUND_INDEX_DEFAULTS.minIntervalMs,
      BACKGROUND_INDEX_DEFAULTS.maxIntervalMs
    ),
  }
}

function defaultTick(config: BackgroundIndexConfig): () => Promise<boolean> {
  return async () => {
    try {
      const state = await syncIndex(config.network, {
        maxBlocks: config.blocksPerTick,
      })
      return state.lastError !== null
    } catch {
      // syncIndex never throws by contract; treat anything else as failure.
      return true
    }
  }
}

const globalForBackgroundIndex = globalThis as typeof globalThis & {
  __qauExplorerBackgroundIndex?: BackgroundIndexHandle
}

/**
 * Start the driver unless one already runs in this process (idempotent across
 * HMR / repeated register() calls). Returns null when disabled.
 */
export function startBackgroundIndex(
  config: BackgroundIndexConfig,
  deps: BackgroundIndexDeps = {}
): BackgroundIndexHandle | null {
  if (!config.enabled) return null
  const existing = globalForBackgroundIndex.__qauExplorerBackgroundIndex
  if (existing) return existing

  const tick = deps.tick ?? defaultTick(config)
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | null = null

  const schedule = (delayMs: number) => {
    if (stopped) return
    timer = setTimeout(async () => {
      timer = null
      if (stopped) return
      const failed = await tick()
      schedule(failed ? config.backoffMs : config.intervalMs)
    }, delayMs)
    // Never keep the Node process alive just for the indexer (one-off builds,
    // CLI tools and deploy scripts must exit on their own).
    timer.unref?.()
  }

  const handle: BackgroundIndexHandle = {
    stop: () => {
      stopped = true
      if (timer) clearTimeout(timer)
      timer = null
      delete globalForBackgroundIndex.__qauExplorerBackgroundIndex
    },
  }
  globalForBackgroundIndex.__qauExplorerBackgroundIndex = handle
  schedule(config.intervalMs)
  return handle
}

/** Read the environment config and start the driver (no-op when disabled). */
export function startBackgroundIndexFromEnv(
  env: Record<string, string | undefined> = process.env
): BackgroundIndexHandle | null {
  return startBackgroundIndex(resolveBackgroundIndexConfig(env))
}
