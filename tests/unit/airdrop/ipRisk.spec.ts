import { expect, test } from "@playwright/test"

import {
  classifyIpApiResponse,
  isIndonesianMobileReview,
  isPrivateOrLocalIp,
  lookupIpRisk,
  resetIpRiskCacheForTests,
} from "@/lib/airdrop/ipRisk"

const originalFetch = globalThis.fetch

test.afterEach(() => {
  globalThis.fetch = originalFetch
  resetIpRiskCacheForTests()
})

test.describe("ipRisk — server-side IP/ASN reputation", () => {
  test("residential IP is low risk", () => {
    const r = classifyIpApiResponse({
      status: "success",
      proxy: false,
      hosting: false,
      mobile: false,
      as: "AS7552 Viettel Group",
      org: "Viettel",
      country: "Vietnam",
      city: "Hanoi",
    })
    expect(r.status).toBe("ok")
    expect(r.riskLevel).toBe("low")
    expect(r.asn).toBe("AS7552")
  })

  test("proxy or hosting IP is high risk with ASN extracted", () => {
    const r = classifyIpApiResponse({
      status: "success",
      proxy: true,
      hosting: true,
      as: "AS63023 GTHost",
      org: "GTHost",
      country: "United States",
      city: "Los Angeles",
    })
    expect(r.riskLevel).toBe("high")
    expect(r.proxy).toBe(true)
    expect(r.hosting).toBe(true)
    expect(r.asn).toBe("AS63023")
  })

  test("hosting provider ASN/org keyword is high risk", () => {
    const r = classifyIpApiResponse({
      status: "success",
      proxy: false,
      hosting: false,
      as: "AS214996 netcup GmbH",
      org: "netcup GmbH",
      country: "United States",
    })
    expect(r.riskLevel).toBe("high")
    expect(r.detail).toContain("hosting-org")
  })

  test("failed lookup becomes unknown (fail closed)", () => {
    const r = classifyIpApiResponse({
      status: "fail",
      message: "reserved range",
    })
    expect(r.status).toBe("unknown")
    expect(r.riskLevel).toBe("unknown")
  })

  test("private and loopback addresses are not sent to external API", async () => {
    expect(isPrivateOrLocalIp("127.0.0.1")).toBe(true)
    expect(isPrivateOrLocalIp("10.1.2.3")).toBe(true)
    expect(isPrivateOrLocalIp("192.168.1.1")).toBe(true)
    expect(isPrivateOrLocalIp("203.0.113.10")).toBe(false)

    let called = 0
    globalThis.fetch = async () => {
      called += 1
      return Response.json({ status: "success" })
    }
    const r = await lookupIpRisk("10.0.0.5")
    expect(r.riskLevel).toBe("unknown")
    expect(called).toBe(0)
  })

  test("network error is unknown, not low risk", async () => {
    globalThis.fetch = async () => {
      throw new Error("network down")
    }
    const r = await lookupIpRisk("203.0.113.10")
    expect(r.status).toBe("unknown")
    expect(r.riskLevel).toBe("unknown")
  })

  test("Indonesian mobile ASN is flagged for manual review", () => {
    expect(
      isIndonesianMobileReview({
        country: "Indonesia",
        asn: "AS4761",
        mobile: true,
      })
    ).toBe(true)
    expect(
      isIndonesianMobileReview({
        country: "印度尼西亚",
        asn: "AS23693",
        mobile: false,
      })
    ).toBe(true)
    expect(
      isIndonesianMobileReview({
        country: "Vietnam",
        asn: "AS4761",
        mobile: true,
      })
    ).toBe(false)
  })
})
