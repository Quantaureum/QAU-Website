/**
 * GitHub account quality signals for airdrop anti-sybil checks.
 *
 * The OAuth callback already enforces "account >= 1 year old". That alone is
 * cheap to bypass with bulk-bought dormant accounts. Here we capture public
 * profile signals at login (repos / followers / following + latest public
 * event) so the registration route can hold genuinely dormant accounts when
 * they also show other risk markers (proxy IP, burst timing, etc.).
 *
 * The activity lookup is best-effort: when the GitHub events API fails we
 * mark activityKnown=false so callers fail closed rather than treating an
 * unknown as "no activity".
 */

export interface GithubQualityInput {
  publicRepos: number | null
  followers: number | null
  following: number | null
  lastPublicEventAt: string | null
  activityKnown: boolean
  /** Public repos created in the last 30 days; null when unavailable. */
  recentRepos30d?: number | null
}

export interface GithubQualityAssessment {
  known: boolean
  lowActivity: boolean
  repoBurst: boolean
  detail: string
}

export function assessGithubQuality(
  input: GithubQualityInput | null | undefined
): GithubQualityAssessment {
  if (
    !input ||
    !input.activityKnown ||
    input.publicRepos === null ||
    input.followers === null ||
    input.following === null
  ) {
    return {
      known: false,
      lowActivity: false,
      repoBurst: false,
      detail: "GitHub profile quality signals unavailable",
    }
  }
  const lowActivity =
    input.publicRepos === 0 &&
    input.followers === 0 &&
    input.following <= 1 &&
    !input.lastPublicEventAt
  const repoBurst =
    typeof input.recentRepos30d === "number" && input.recentRepos30d > 20
  return {
    known: true,
    lowActivity,
    repoBurst,
    detail: lowActivity
      ? "GitHub account has 0 public repos, 0 followers, following<=1 and no public events"
      : `GitHub profile: repos=${input.publicRepos} followers=${input.followers} following=${input.following} last_event=${input.lastPublicEventAt ? "yes" : "no"} recent30d=${input.recentRepos30d ?? "n/a"}`,
  }
}

/** Parse GitHub /user numeric fields safely (missing -> null). */
export function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

export interface LastPublicEventResult {
  known: boolean
  lastEventAt: string | null
}

export interface RecentRepoCountResult {
  known: boolean
  count30d: number | null
}

/**
 * Fetch the most recent public event for a GitHub login using the OAuth
 * access token. Used at OAuth callback time; failures are non-fatal but set
 * known=false.
 */
export async function fetchLastPublicEventAt(
  login: string,
  accessToken: string
): Promise<LastPublicEventResult> {
  if (!login || !accessToken) return { known: false, lastEventAt: null }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  try {
    const res = await fetch(
      `https://api.github.com/users/${encodeURIComponent(login)}/events/public?per_page=1`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
        },
        signal: controller.signal,
        cache: "no-store",
      }
    )
    if (!res.ok) return { known: false, lastEventAt: null }
    const events = (await res.json()) as Array<{ created_at?: string }>
    const first = Array.isArray(events) ? events[0]?.created_at : undefined
    return {
      known: true,
      lastEventAt: typeof first === "string" ? first : null,
    }
  } catch {
    return { known: false, lastEventAt: null }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Count public repositories created in the last 30 days. Uses the user's
 * OAuth token; best-effort (known=false on API failure). The first 100
 * newest repos are enough to detect the >20 burst pattern.
 */
export async function fetchRecentPublicRepoCount(
  login: string,
  accessToken: string
): Promise<RecentRepoCountResult> {
  if (!login || !accessToken) return { known: false, count30d: null }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  try {
    const res = await fetch(
      `https://api.github.com/users/${encodeURIComponent(login)}/repos?per_page=100&sort=created&direction=desc`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/vnd.github+json",
        },
        signal: controller.signal,
        cache: "no-store",
      }
    )
    if (!res.ok) return { known: false, count30d: null }
    const repos = (await res.json()) as Array<{ created_at?: string }>
    if (!Array.isArray(repos)) return { known: false, count30d: null }
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000
    const count = repos.filter((r) => {
      const ts = new Date(String(r.created_at || "")).getTime()
      return Number.isFinite(ts) && ts >= cutoff
    }).length
    return { known: true, count30d: count }
  } catch {
    return { known: false, count30d: null }
  } finally {
    clearTimeout(timer)
  }
}
