import { expect, test } from "@playwright/test"

import {
  assessGithubQuality,
  fetchLastPublicEventAt,
  fetchRecentPublicRepoCount,
  numberOrNull,
} from "@/lib/airdrop/githubQuality"

const originalFetch = globalThis.fetch

test.afterEach(() => {
  globalThis.fetch = originalFetch
})

test.describe("githubQuality — dormant GitHub account signals", () => {
  test("known dormant account is flagged low activity", () => {
    const r = assessGithubQuality({
      publicRepos: 0,
      followers: 0,
      following: 1,
      lastPublicEventAt: null,
      activityKnown: true,
    })
    expect(r.known).toBe(true)
    expect(r.lowActivity).toBe(true)
  })

  test("account with public repo or follower is not low activity", () => {
    expect(
      assessGithubQuality({
        publicRepos: 1,
        followers: 0,
        following: 0,
        lastPublicEventAt: null,
        activityKnown: true,
      }).lowActivity
    ).toBe(false)
    expect(
      assessGithubQuality({
        publicRepos: 0,
        followers: 1,
        following: 0,
        lastPublicEventAt: null,
        activityKnown: true,
      }).lowActivity
    ).toBe(false)
  })

  test("more than 20 repos created in 30 days is repoBurst", () => {
    const r = assessGithubQuality({
      publicRepos: 92,
      followers: 3,
      following: 1,
      lastPublicEventAt: "2026-12-31T00:00:00Z",
      activityKnown: true,
      recentRepos30d: 21,
    })
    expect(r.known).toBe(true)
    expect(r.repoBurst).toBe(true)
    expect(
      assessGithubQuality({
        publicRepos: 92,
        followers: 3,
        following: 1,
        lastPublicEventAt: "2026-12-31T00:00:00Z",
        activityKnown: true,
        recentRepos30d: 20,
      }).repoBurst
    ).toBe(false)
  })

  test("failed activity lookup is unknown (not low activity)", () => {
    const r = assessGithubQuality({
      publicRepos: 0,
      followers: 0,
      following: 0,
      lastPublicEventAt: null,
      activityKnown: false,
    })
    expect(r.known).toBe(false)
    expect(r.lowActivity).toBe(false)
  })

  test("missing profile fields are unknown", () => {
    expect(assessGithubQuality(null).known).toBe(false)
    expect(numberOrNull(undefined)).toBeNull()
    expect(numberOrNull(3)).toBe(3)
  })

  test("fetchLastPublicEventAt reads the latest timestamp", async () => {
    globalThis.fetch = async () =>
      Response.json([{ created_at: "2026-12-30T10:00:00Z" }])
    const r = await fetchLastPublicEventAt("octocat", "token")
    expect(r.known).toBe(true)
    expect(r.lastEventAt).toBe("2026-12-30T10:00:00Z")
  })

  test("fetchRecentPublicRepoCount counts last-30-day repos", async () => {
    const now = Date.now()
    const recent = new Date(now - 60 * 1000).toISOString()
    const old = new Date(now - 60 * 24 * 3600 * 1000).toISOString()
    globalThis.fetch = async () =>
      Response.json([
        { created_at: recent },
        { created_at: recent },
        { created_at: old },
      ])
    const r = await fetchRecentPublicRepoCount("octocat", "token")
    expect(r.known).toBe(true)
    expect(r.count30d).toBe(2)
  })

  test("fetchRecentPublicRepoCount failure is unknown", async () => {
    globalThis.fetch = async () => {
      throw new Error("github unavailable")
    }
    const r = await fetchRecentPublicRepoCount("octocat", "token")
    expect(r.known).toBe(false)
    expect(r.count30d).toBeNull()
  })

  test("fetchLastPublicEventAt failure is unknown", async () => {
    globalThis.fetch = async () => {
      throw new Error("github unavailable")
    }
    const r = await fetchLastPublicEventAt("octocat", "token")
    expect(r.known).toBe(false)
    expect(r.lastEventAt).toBeNull()
  })
})
