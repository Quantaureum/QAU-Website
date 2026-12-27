import { expect, test } from "@playwright/test"

import { ipv4Subnet24, ipv6Subnet64 } from "../../src/lib/sybil/signals"

test.describe("ipv6Subnet64", () => {
  test("groups IPv6 clients by /64 instead of an empty bucket", () => {
    expect(ipv6Subnet64("2001:db8:abcd:12::1")).toBe("2001:db8:abcd:12::/64")
    expect(ipv6Subnet64("2001:0db8:ABCD:0012:ffff:1:2:3")).toBe(
      "2001:db8:abcd:12::/64"
    )
  })

  test("returns null for IPv4, mapped IPv4 and malformed values", () => {
    expect(ipv6Subnet64("203.0.113.7")).toBeNull()
    expect(ipv6Subnet64("::ffff:203.0.113.7")).toBeNull()
    expect(ipv6Subnet64("2001:db8:::1")).toBeNull()
    expect(ipv6Subnet64("unknown")).toBeNull()
  })
})

test.describe("ipv4Subnet24", () => {
  test("keeps the /24 grouping for IPv4", () => {
    expect(ipv4Subnet24("203.0.113.7")).toBe("203.0.113.0/24")
    expect(ipv4Subnet24("2001:db8::1")).toBeNull()
  })
})
