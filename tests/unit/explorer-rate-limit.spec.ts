import { expect, test } from "@playwright/test"

import {
  explorerRateLimit,
  guardExplorerRequest,
  MAX_TRACKED_CLIENTS,
  MAX_UNITS_PER_WINDOW,
} from "../../src/lib/explorer/rateLimit"

function headersForIp(ip: string | undefined): Headers {
  const h = new Headers()
  // Simulate the trusted proxy appending the peer address.
  if (ip) h.set("x-forwarded-for", `10.0.0.1, ${ip}`)
  return h
}

test.beforeEach(() => {
  // The module keeps one Map instance per process (the global reference is
  // only a handle for HMR); clear its contents rather than dropping the key.
  ;(
    globalThis as unknown as { __qauExplorerRateLimit?: Map<string, unknown> }
  ).__qauExplorerRateLimit?.clear()
})

test.describe("explorer rate limit", () => {
  test("allows the first requests and returns no retryAfter", () => {
    const verdict = explorerRateLimit(headersForIp("203.0.113.7"))
    expect(verdict.allowed).toBe(true)
    expect(verdict.retryAfter).toBe(0)
  })

  test("denies requests past the per-IP budget within the window", () => {
    const h = headersForIp("203.0.113.7")
    let denied = 0
    for (let i = 0; i < MAX_UNITS_PER_WINDOW + 1; i++) {
      const verdict = explorerRateLimit(h)
      if (!verdict.allowed) {
        denied++
        expect(verdict.retryAfter).toBeGreaterThan(0)
        expect(verdict.retryAfter).toBeLessThanOrEqual(60)
      }
    }
    expect(denied).toBe(1)
  })

  test("charges the upstream-call weight against the per-IP budget", () => {
    const h = headersForIp("203.0.113.7")
    // Two ~52-call blocks?limit=50 fan-outs fit the window; the third is
    // denied.
    expect(explorerRateLimit(h, 52).allowed).toBe(true)
    expect(explorerRateLimit(h, 52).allowed).toBe(true)
    expect(explorerRateLimit(h, 52).allowed).toBe(false)
    // A lighter fan-out still fits the remaining units, then the window is
    // spent.
    expect(explorerRateLimit(h, 12).allowed).toBe(true)
    expect(explorerRateLimit(h, 12).allowed).toBe(false)
  })

  test("clamps an oversized weight to one window budget", () => {
    const h = headersForIp("203.0.113.7")
    expect(explorerRateLimit(h, 10_000).allowed).toBe(true)
    expect(explorerRateLimit(h, 1).allowed).toBe(false)
  })

  test("treats invalid weights as a single unit", () => {
    const h = headersForIp("203.0.113.7")
    expect(explorerRateLimit(h, Number.NaN).allowed).toBe(true)
    expect(explorerRateLimit(h, 0).allowed).toBe(true)
    expect(explorerRateLimit(h, -5).allowed).toBe(true)
    // Three units spent so far; the rest of the window still fits.
    expect(explorerRateLimit(h, MAX_UNITS_PER_WINDOW - 3).allowed).toBe(true)
    expect(explorerRateLimit(h, 1).allowed).toBe(false)
  })

  test("tracks clients independently — a spoofed leftmost XFF entry cannot share or shift budgets", () => {
    // Same client rotating a spoofed leftmost entry: the trusted tail is
    // identical, so all of these count against one bucket.
    let denied = 0
    for (let i = 0; i < MAX_UNITS_PER_WINDOW + 10; i++) {
      const h = new Headers({
        "x-forwarded-for": `${i}.2.3.4, 203.0.113.7`,
      })
      if (!explorerRateLimit(h).allowed) denied++
    }
    expect(denied).toBeGreaterThan(0)

    // A different real client is unaffected.
    const other = explorerRateLimit(headersForIp("198.51.100.23"))
    expect(other.allowed).toBe(true)
  })

  test("returns unknown-header clients a shared bucket without failing open", () => {
    let denied = 0
    for (let i = 0; i < MAX_UNITS_PER_WINDOW + 1; i++) {
      if (!explorerRateLimit(new Headers()).allowed) denied++
    }
    expect(denied).toBe(1)
  })

  test("guardExplorerRequest returns a 429 with Retry-After when over budget", async () => {
    const h = headersForIp("203.0.113.7")
    let last: Response | null = null
    for (let i = 0; i < MAX_UNITS_PER_WINDOW + 1; i++) {
      last = guardExplorerRequest(
        new Request("http://x/api/explorer/stats", { headers: h })
      )
    }
    expect(last).not.toBeNull()
    expect(last!.status).toBe(429)
    expect(Number(last!.headers.get("retry-after"))).toBeGreaterThan(0)
    const body = (await last!.json()) as { error: string }
    expect(body.error).toBe("rate_limited")
  })

  test("guardExplorerRequest returns null while under budget", () => {
    const res = guardExplorerRequest(
      new Request("http://x/api/explorer/stats", {
        headers: headersForIp("203.0.113.8"),
      })
    )
    expect(res).toBeNull()
  })

  test("guardExplorerRequest charges the request's upstream-call weight", () => {
    const mkReq = () =>
      new Request("http://x/api/explorer/blocks?limit=50", {
        headers: headersForIp("203.0.113.7"),
      })
    // Two ~52-unit fan-outs fit; the third is over budget.
    expect(guardExplorerRequest(mkReq(), 52)).toBeNull()
    expect(guardExplorerRequest(mkReq(), 52)).toBeNull()
    const denied = guardExplorerRequest(mkReq(), 52)
    expect(denied).not.toBeNull()
    expect(denied!.status).toBe(429)
  })

  test("a flood of fresh client IPs cannot reset an active client's budget", () => {
    const target = headersForIp("203.0.113.7")
    let deniedBefore = 0
    for (let i = 0; i < MAX_UNITS_PER_WINDOW + 1; i++) {
      if (!explorerRateLimit(target).allowed) deniedBefore++
    }
    expect(deniedBefore).toBe(1)

    // Flood with more unique client IPs than the tracking bound.
    for (let i = 0; i < MAX_TRACKED_CLIENTS + 50; i++) {
      const second = Math.floor(i / 256) % 256
      const fourth = i % 256
      explorerRateLimit(headersForIp(`198.51.${second}.${fourth}`))
    }

    // The table stays bounded and the original client's exhausted budget was
    // not wiped by the flood: it is still denied for the rest of its window.
    const tracked = (
      globalThis as unknown as { __qauExplorerRateLimit?: Map<string, unknown> }
    ).__qauExplorerRateLimit
    expect(tracked?.size).toBeLessThanOrEqual(MAX_TRACKED_CLIENTS)
    const verdict = explorerRateLimit(target)
    expect(verdict.allowed).toBe(false)
    expect(verdict.retryAfter).toBeGreaterThan(0)
  })

  test("a rejected client that keeps retrying keeps its bucket under eviction pressure", () => {
    const target = headersForIp("203.0.113.7")
    // Exhaust the window; the final request is rejected.
    for (let i = 0; i < MAX_UNITS_PER_WINDOW; i++) {
      expect(explorerRateLimit(target).allowed).toBe(true)
    }
    expect(explorerRateLimit(target).allowed).toBe(false)

    // Flood with more unique client IPs than the tracking bound, in chunks.
    // Each flood client makes two requests so no single-hit buckets exist and
    // eviction falls through to strict LRU. Between chunks the denied client
    // retries (still rejected) — those rejections must refresh its bucket's
    // recency, or strict LRU would evict it and reset its spent budget.
    const chunkSize = (MAX_TRACKED_CLIENTS + 50) / 10
    for (let chunk = 0; chunk < 10; chunk++) {
      expect(explorerRateLimit(target).allowed).toBe(false)
      for (let i = 0; i < chunkSize; i++) {
        const n = chunk * chunkSize + i
        const second = Math.floor(n / 256) % 256
        const fourth = n % 256
        const flood = headersForIp(`198.51.${second}.${fourth}`)
        explorerRateLimit(flood)
        explorerRateLimit(flood)
      }
    }

    // The rejected client's bucket survived the flood: its spent budget was
    // not reset, so it is still denied for the rest of its window.
    const verdict = explorerRateLimit(target)
    expect(verdict.allowed).toBe(false)
    expect(verdict.retryAfter).toBeGreaterThan(0)
  })
})

test("a single client cannot burst past the gateway queue budget", () => {
  ;(
    globalThis as unknown as { __qauExplorerBurstLimit?: Map<string, unknown> }
  ).__qauExplorerBurstLimit?.clear()
  const h = headersForIp("203.0.113.99")
  let firstDenied = -1
  for (let i = 0; i < 20; i++) {
    const res = guardExplorerRequest(
      new Request("https://explorer.test/api/explorer/block/1", { headers: h })
    )
    if (res && firstDenied < 0) firstDenied = i
  }
  expect(firstDenied).toBeGreaterThan(0)
  expect(firstDenied).toBeLessThanOrEqual(12)
})
