import { expect, test } from "@playwright/test"

import bugBountyMsg from "@/intl/en/page-bug-bounty.json"
import communityMsg from "@/intl/en/page-community.json"
import openSourceMsg from "@/intl/en/page-open-source.json"
import resourcesMsg from "@/intl/en/page-resources.json"
import roadmapMsg from "@/intl/en/page-roadmap.json"
import whatIsQauMsg from "@/intl/en/page-what-is-qau.json"
import whatIsMsg from "@/intl/en/page-what-is-quantaureum.json"
import networkMsg from "@/intl/en/page-what-is-the-quantaureum-network.json"

// The chain signs with the round-3 CRYSTALS-Dilithium3 parameter set (circl
// mode3: 1,952-byte public key, 3,293-byte signature) — not the FIPS 204
// ML-DSA byte format — so copy must name CRYSTALS-Dilithium3 / Kyber768 and
// must not present ML-DSA-65 / FIPS 204 as the implemented scheme.
test("PQC copy names the round-3 CRYSTALS parameter sets", () => {
  const sources = [
    whatIsMsg,
    roadmapMsg,
    resourcesMsg,
    bugBountyMsg,
    whatIsQauMsg,
    openSourceMsg,
  ]
  const allPqc = sources.map((s) => JSON.stringify(s)).join("\n")
  expect(allPqc).toContain("CRYSTALS-Dilithium3")
  expect(allPqc).toContain("CRYSTALS-Kyber768")
  // The equivalence phrasings must stay gone: the implemented scheme is not
  // ML-DSA-65 / FIPS 204, and "no classical fallback"-style absolutes are
  // reserved for what the protocol actually enforces (no ECDSA/BLS/Ed25519
  // signatures accepted).
  expect(allPqc).not.toMatch(/ML-DSA-65/)
  expect(allPqc).not.toMatch(/Dilithium3 \(NIST FIPS 204\)/)
  expect(allPqc).not.toMatch(/Kyber768 \(NIST FIPS 203\)/)
  expect(allPqc).not.toMatch(/no classical (fallback|cryptography)/i)
})

// Scale claims must be backed by evidence. The Explorer shows a tiny live
// network, so template-scale copy ("thousands of nodes", "hundreds of
// thousands" of community, "12,000+ contributors") is misleading.
test("network and community copy drops unfounded scale claims and 2024 data", () => {
  const networkSer = JSON.stringify(networkMsg)
  expect(networkSer).not.toMatch(/thousands of independent computers/)
  expect(networkSer).not.toMatch(/how many transactions were settled in 2024/)
  expect(networkSer).not.toMatch(
    /hundreds of thousands of developers|thousands of open-source contributors/
  )

  const communitySer = JSON.stringify(communityMsg)
  expect(communitySer).not.toMatch(/hundreds of thousands/)
  expect(communitySer).not.toMatch(/thousands of open-source contributors/)
})
