// Pure presentation helpers for the airdrop conversion UI: pool framing,
// milestone progress and GitHub account-age math. No side effects, so the
// funnel UI stays unit-testable.

export const PROGRESS_THRESHOLD = 1_000
export const GITHUB_MIN_AGE_DAYS = 365

/** Whole QAU in the pool (maxSlots × amountPerUser). */
export function poolQau(maxSlots: number, amountPerUser: number): number {
  if (!Number.isFinite(maxSlots) || !Number.isFinite(amountPerUser)) return 0
  return Math.max(0, Math.round(maxSlots * amountPerUser))
}

/**
 * The live counter only renders once it is a positive signal: below the
 * threshold the UI shows "limited slots" instead of "3/80000".
 */
export function shouldShowProgress(registered: number): boolean {
  return Number.isFinite(registered) && registered >= PROGRESS_THRESHOLD
}

/** Clamped 0..1 ratio for the milestone progress bar. */
export function progressRatio(registered: number, maxSlots: number): number {
  if (
    !Number.isFinite(registered) ||
    !Number.isFinite(maxSlots) ||
    maxSlots <= 0
  ) {
    return 0
  }
  return Math.min(1, Math.max(0, registered / maxSlots))
}

/** Account age in whole days, or null when GitHub gave no created_at. */
export function githubAccountAgeDays(
  createdAtIso: string | null | undefined,
  now: Date = new Date()
): number | null {
  if (!createdAtIso) return null
  const created = new Date(createdAtIso)
  if (Number.isNaN(created.getTime())) return null
  return Math.floor((now.getTime() - created.getTime()) / 86_400_000)
}

/** Eligible = GitHub account at least one year old; null = unknown. */
export function isGithubAgeEligible(
  createdAtIso: string | null | undefined,
  now: Date = new Date()
): boolean | null {
  const days = githubAccountAgeDays(createdAtIso, now)
  return days === null ? null : days >= GITHUB_MIN_AGE_DAYS
}

/** Days until a GitHub account reaches the one-year mark (0 when eligible). */
export function daysUntilGithubEligible(
  createdAtIso: string,
  now: Date = new Date()
): number {
  const days = githubAccountAgeDays(createdAtIso, now)
  if (days === null) return 0
  return Math.max(0, GITHUB_MIN_AGE_DAYS - days)
}
