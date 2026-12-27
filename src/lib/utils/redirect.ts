/**
 * Collapse any leading run of slashes/backslashes to a single "/" so a
 * redirect pathname can never be interpreted as a protocol-relative URL
 * (e.g. "//evil.example") when resolved against the site origin.
 */
export function canonicalRedirectPath(pathname: string): string {
  const collapsed = pathname.replace(/^[/\\]+/, "/")
  return collapsed.startsWith("/") ? collapsed : `/${collapsed}`
}

/**
 * Rebuild a redirect Location on `siteUrl` using only pathname/search/hash, so
 * no residual host or port (e.g. localhost:3000 from a reverse proxy) leaks.
 * Leading slashes are collapsed before resolution so a pathname beginning with
 * "//" can never be parsed as an external authority. Returns null if the
 * rebuilt URL would not stay on the site origin.
 */
export function buildSiteRedirectLocation(
  location: string,
  siteUrl: string
): string | null {
  try {
    const locUrl = new URL(location, siteUrl)
    const absolute = new URL(
      `${canonicalRedirectPath(locUrl.pathname)}${locUrl.search}${locUrl.hash}`,
      siteUrl
    )
    if (absolute.origin !== new URL(siteUrl).origin) return null
    return absolute.toString()
  } catch {
    return null
  }
}
