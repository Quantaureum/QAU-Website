import { expect, test } from "@playwright/test"

import { explorerPageRateLimited } from "../../src/lib/explorer/pageGuard"
import {
  guardExplorerRequest,
  MAX_UNITS_PER_WINDOW,
} from "../../src/lib/explorer/rateLimit"

function headersForIp(ip: string): Headers {
  const h = new Headers()
  // Simulate the trusted proxy appending the peer address.
  h.set("x-forwarded-for", `10.0.0.1, ${ip}`)
  return h
}

test.beforeEach(() => {
  // The module keeps one Map instance per process; clear its contents so
  // budgets from other tests in this worker do not leak.
  ;(
    globalThis as unknown as { __qauExplorerRateLimit?: Map<string, unknown> }
  ).__qauExplorerRateLimit?.clear()
})

test.describe("explorer page guard", () => {
  test("allows the first render and charges the given weight", async () => {
    const h = headersForIp("203.0.113.7")
    expect(await explorerPageRateLimited(12, h)).toBe(false)
    // The charged units are visible in the shared per-IP bucket.
    const buckets = (
      globalThis as unknown as {
        __qauExplorerRateLimit?: Map<string, { count: number }>
      }
    ).__qauExplorerRateLimit
    expect(buckets?.get("203.0.113.7")?.count).toBe(12)
  })

  test("limits renders once the weighted budget is spent", async () => {
    const h = headersForIp("203.0.113.7")
    // A validators-page fan-out (~52 upstream calls) fits twice per window;
    // the third render is limited and must skip its RPC work.
    expect(await explorerPageRateLimited(52, h)).toBe(false)
    expect(await explorerPageRateLimited(52, h)).toBe(false)
    expect(await explorerPageRateLimited(52, h)).toBe(true)
  })

  test("clamps oversized weights to one window budget", async () => {
    const h = headersForIp("203.0.113.7")
    // A heavy page variant can exceed the budget outright (e.g. a
    // transactions page at limit=50 costs ~151 units) — it must stay
    // reachable once per window instead of being permanently impossible.
    expect(await explorerPageRateLimited(MAX_UNITS_PER_WINDOW + 500, h)).toBe(
      false
    )
    expect(await explorerPageRateLimited(1, h)).toBe(true)
  })

  test("shares the per-IP budget with the API-route guard", async () => {
    const h = headersForIp("203.0.113.7")
    // Two page renders (~52 units each) spend the window; the same client's
    // API request is then denied from the one shared bucket.
    expect(await explorerPageRateLimited(52, h)).toBe(false)
    expect(await explorerPageRateLimited(52, h)).toBe(false)
    const denied = guardExplorerRequest(
      new Request("http://x/api/explorer/blocks?limit=50", { headers: h }),
      52
    )
    expect(denied).not.toBeNull()
    expect(denied!.status).toBe(429)
  })

  test("keeps different clients independent", async () => {
    const a = headersForIp("203.0.113.7")
    const b = headersForIp("198.51.100.23")
    expect(await explorerPageRateLimited(MAX_UNITS_PER_WINDOW, a)).toBe(false)
    // Client a is now over budget...
    expect(await explorerPageRateLimited(1, a)).toBe(true)
    // ...while a fresh client is unaffected.
    expect(await explorerPageRateLimited(1, b)).toBe(false)
  })

  test("treats invalid weights as a single unit", async () => {
    const h = headersForIp("203.0.113.7")
    expect(await explorerPageRateLimited(Number.NaN, h)).toBe(false)
    expect(await explorerPageRateLimited(0, h)).toBe(false)
    expect(await explorerPageRateLimited(-5, h)).toBe(false)
    // Three units spent so far; the rest of the window still fits.
    expect(await explorerPageRateLimited(MAX_UNITS_PER_WINDOW - 3, h)).toBe(
      false
    )
    expect(await explorerPageRateLimited(1, h)).toBe(true)
  })
})

test("explorer RSC pages obey the short-window burst cap (run-32)", async () => {
  ;(
    globalThis as unknown as { __qauExplorerBurstLimit?: Map<string, unknown> }
  ).__qauExplorerBurstLimit?.clear()
  ;(
    globalThis as unknown as { __qauExplorerRateLimit?: Map<string, unknown> }
  ).__qauExplorerRateLimit?.clear()
  const h = headersForIp("203.0.113.88")
  let limitedAt = -1
  for (let i = 0; i < 20; i++) {
    if (await explorerPageRateLimited(1, h)) {
      limitedAt = i
      break
    }
  }
  expect(limitedAt).toBeGreaterThan(0)
  expect(limitedAt).toBeLessThanOrEqual(12)
})
