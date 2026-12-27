import { expect, test } from "@playwright/test"

import {
  buildSiteRedirectLocation,
  canonicalRedirectPath,
} from "../../src/lib/utils/redirect"

const SITE_URL = "https://quantaureum.com"
const SITE_ORIGIN = new URL(SITE_URL).origin

test.describe("canonicalRedirectPath", () => {
  test("collapses leading slashes so a pathname cannot become an authority", () => {
    expect(canonicalRedirectPath("//evil.example")).toBe("/evil.example")
    expect(canonicalRedirectPath("///evil.example/path")).toBe(
      "/evil.example/path"
    )
    expect(canonicalRedirectPath("/\\evil.example")).toBe("/evil.example")
  })

  test("keeps ordinary root-relative paths intact", () => {
    expect(canonicalRedirectPath("/foo/bar")).toBe("/foo/bar")
    expect(canonicalRedirectPath("/pcm//evil.example")).toBe(
      "/pcm//evil.example"
    )
    expect(canonicalRedirectPath("foo")).toBe("/foo")
    expect(canonicalRedirectPath("/")).toBe("/")
  })
})

test.describe("buildSiteRedirectLocation", () => {
  test("re-homes a double-slash Location onto the site origin", () => {
    const location = buildSiteRedirectLocation(
      `${SITE_URL}//evil.example`,
      SITE_URL
    )
    expect(location).not.toBeNull()
    const target = new URL(location as string)
    expect(target.origin).toBe(SITE_ORIGIN)
    expect(target.pathname).toBe("/evil.example")
  })

  test("protocol-relative Locations never escape the site origin", () => {
    const location = buildSiteRedirectLocation("//evil.example", SITE_URL)
    expect(location).not.toBeNull()
    const target = new URL(location as string)
    expect(target.origin).toBe(SITE_ORIGIN)
  })

  test("strips reverse-proxy host/port and preserves search and hash", () => {
    const location = buildSiteRedirectLocation(
      "https://localhost:3000/en/foo?a=1#section",
      SITE_URL
    )
    expect(location).toBe(`${SITE_URL}/en/foo?a=1#section`)
  })

  test("fails closed on an unparsable Location", () => {
    expect(buildSiteRedirectLocation("http://[invalid", SITE_URL)).toBeNull()
  })
})
