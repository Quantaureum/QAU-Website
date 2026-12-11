import { expect, test } from "@playwright/test"

import {
  daysUntilGithubEligible,
  githubAccountAgeDays,
  isGithubAgeEligible,
  poolQau,
  progressRatio,
  shouldShowProgress,
} from "@/lib/airdrop/conversion"

// Airdrop conversion UI helpers: the raw registration counter is hidden until
// it becomes a positive signal, and GitHub age math feeds the eligibility
// checker. All pure functions.

const NOW = new Date("2026-12-12T00:00:00.000Z")

test("poolQau multiplies slots by the per-user amount", () => {
  expect(poolQau(80_000, 50)).toBe(4_000_000)
  expect(poolQau(0, 50)).toBe(0)
  expect(poolQau(Number.NaN, 50)).toBe(0)
})

test("the progress bar only appears from the 1,000 milestone", () => {
  expect(shouldShowProgress(0)).toBe(false)
  expect(shouldShowProgress(999)).toBe(false)
  expect(shouldShowProgress(1_000)).toBe(true)
})

test("progressRatio is clamped to 0..1 and safe on bad input", () => {
  expect(progressRatio(500, 80_000)).toBe(500 / 80_000)
  expect(progressRatio(90_000, 80_000)).toBe(1)
  expect(progressRatio(-5, 80_000)).toBe(0)
  expect(progressRatio(10, 0)).toBe(0)
  expect(progressRatio(Number.NaN, 80_000)).toBe(0)
})

test("githubAccountAgeDays computes whole days and tolerates junk", () => {
  expect(githubAccountAgeDays("2025-12-12T00:00:00Z", NOW)).toBe(365)
  expect(githubAccountAgeDays("2026-12-11T00:00:00Z", NOW)).toBe(1)
  expect(githubAccountAgeDays(null, NOW)).toBeNull()
  expect(githubAccountAgeDays("not-a-date", NOW)).toBeNull()
})

test("eligibility is the one-year rule with a day countdown for near misses", () => {
  expect(isGithubAgeEligible("2025-12-12T00:00:00Z", NOW)).toBe(true)
  expect(isGithubAgeEligible("2025-12-13T00:00:00Z", NOW)).toBe(false)
  expect(isGithubAgeEligible(null, NOW)).toBeNull()
  expect(daysUntilGithubEligible("2025-12-13T00:00:00Z", NOW)).toBe(1)
  expect(daysUntilGithubEligible("2020-01-01T00:00:00Z", NOW)).toBe(0)
})
