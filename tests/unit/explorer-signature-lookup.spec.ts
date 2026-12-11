import { existsSync, readdirSync, readFileSync } from "fs"
import { join } from "path"

import { expect, test } from "@playwright/test"

import {
  SCHEME_FACTS,
  signatureLookupFacts,
} from "@/components/Explorer/SignatureLookupResult"

import en from "@/intl/en/page-explorer.json"
import zh from "@/intl/zh/page-explorer.json"
import { getTxDetail } from "@/lib/explorer/api"

// The "Quantum Verify" page used to show a green "verified" badge for any
// transaction it could find, without verifying anything, and named the scheme
// "ML-DSA (Dilithium3)" although the chain signs with the round-3
// CRYSTALS-Dilithium3 parameter set. These specs pin the factual replacement.

const TX_HASH = `0x${"a".repeat(64)}`
const BLOCK_HASH = `0x${"b".repeat(64)}`

/** Keys the lookup page reads; a missing one would render the key itself. */
const PAGE_KEYS = [
  "page-explorer-qv-title",
  "page-explorer-qv-desc",
  "page-explorer-qv-scheme-note",
  "page-explorer-qv-algorithm",
  "page-explorer-qv-pubkey-size",
  "page-explorer-qv-sig-size",
  "page-explorer-qv-placeholder",
  "page-explorer-qv-verifying",
  "page-explorer-qv-verify",
  "page-explorer-qv-invalid",
  "page-explorer-qv-failed",
  "page-explorer-qv-scheme",
  "page-explorer-qv-result",
  "page-explorer-qv-not-performed",
  "page-explorer-transaction",
  "page-explorer-status",
  "page-explorer-breadcrumb-explorer",
  "page-explorer-breadcrumb-quantum-verify",
  "page-explorer-quantum-verify",
]

/** Retired claims: a preset "verified" verdict and unsourced security labels. */
const RETIRED_KEYS = [
  "page-explorer-qv-verified",
  "page-explorer-qv-security-level",
  "page-explorer-qv-quantum-safe",
]

const originalFetch = globalThis.fetch

/** Mock the RPC with one transaction; `signatureType` is omitted when undefined. */
function mockTxRpc(signatureType?: string) {
  globalThis.fetch = async (_, init) => {
    const { method } = JSON.parse(String(init?.body)) as { method: string }
    if (method === "eth_getTransactionByHash") {
      return Response.json({
        result: {
          hash: TX_HASH,
          nonce: "0x0",
          blockHash: BLOCK_HASH,
          blockNumber: "0x9f31",
          transactionIndex: "0x0",
          from: `0x${"1".repeat(40)}`,
          to: `0x${"2".repeat(40)}`,
          value: "0x1",
          gas: "0x5208",
          input: "0x",
          ...(signatureType === undefined ? {} : { signatureType }),
        },
      })
    }
    if (method === "eth_getTransactionReceipt") {
      return Response.json({
        result: {
          transactionHash: TX_HASH,
          status: "0x1",
          gasUsed: "0x5208",
          cumulativeGasUsed: "0x5208",
          contractAddress: null,
          logs: [],
        },
      })
    }
    return Response.json({
      result: { number: "0x9f31", hash: BLOCK_HASH, timestamp: "0x6aa6a0fc" },
    })
  }
}

const enT = (key: "page-explorer-qv-not-performed") => en[key]
const zhT = (key: "page-explorer-qv-not-performed") => zh[key]

test.beforeEach(() => {
  // Fresh RPC cache per spec so a cached transaction cannot leak across tests.
  delete (globalThis as typeof globalThis & { __qauRpcEndpoints?: unknown })
    .__qauRpcEndpoints
})

test.afterEach(() => {
  globalThis.fetch = originalFetch
})

test("the transaction API passes through the scheme the node reports", async () => {
  mockTxRpc("dilithium3")
  const tx = await getTxDetail("mainnet", TX_HASH)
  expect(tx?.signatureType).toBe("dilithium3")
  // The public RPC serves only truncated key material; never fabricate it.
  expect(tx?.publicKey).toBeNull()
  expect(tx?.signature).toBeNull()
})

test("no scheme is invented when the node reports none", async () => {
  mockTxRpc()
  const tx = await getTxDetail("mainnet", TX_HASH)
  expect(tx?.signatureType).toBeNull()
})

test("the lookup shows a reported scheme verbatim", () => {
  const facts = signatureLookupFacts("dilithium3", "success", enT)
  expect(facts.scheme).toBe("dilithium3")
  expect(facts.status).toBe("success")
})

test("the lookup shows a placeholder, not a default, when no scheme is reported", () => {
  expect(signatureLookupFacts(null, "success", enT).scheme).toBe("—")
  expect(signatureLookupFacts(null, "success", enT).scheme).not.toBe(
    "dilithium3"
  )
})

test("the verification row is always the not-yet-performed notice", () => {
  for (const scheme of ["dilithium3", null]) {
    expect(signatureLookupFacts(scheme, "success", enT).verification).toBe(
      en["page-explorer-qv-not-performed"]
    )
    expect(signatureLookupFacts(scheme, "failed", zhT).verification).toBe(
      zh["page-explorer-qv-not-performed"]
    )
  }
  expect(en["page-explorer-qv-not-performed"]).toMatch(/not yet performed/i)
  expect(zh["page-explorer-qv-not-performed"]).toContain("尚未")
})

test("the lookup page has no code path back to a verified badge or ML-DSA name", () => {
  const root = process.cwd()
  const sources = [
    "app/[locale]/explorer/quantum-verify/page.tsx",
    "src/components/Explorer/SignatureLookupResult.tsx",
  ].map((file) => readFileSync(join(root, file), "utf8"))
  for (const source of sources) {
    // No success-styled verdict and no retired verdict key.
    expect(source).not.toMatch(/text-success|bg-success/)
    expect(source).not.toContain("page-explorer-qv-verified")
    // The scheme is never named ML-DSA, nor defaulted when unreported.
    expect(source).not.toContain("ML-DSA-65")
    expect(source).not.toContain('"ML-DSA')
    expect(source).not.toContain('?? "dilithium3"')
  }
})

test("scheme facts name the round-3 parameter set, not the FIPS 204 format", () => {
  const [algorithm, publicKey, signature] = SCHEME_FACTS.map((f) => f.value)
  expect(algorithm).toBe("CRYSTALS-Dilithium3")
  // circl sign/dilithium/mode3 parameter sizes, as used by the chain code.
  expect(publicKey).toBe("1,952 bytes")
  expect(signature).toBe("3,293 bytes")
  for (const { value } of SCHEME_FACTS) {
    expect(value).not.toMatch(/ML-DSA|FIPS/)
  }
  for (const { label } of SCHEME_FACTS) {
    expect(en[label], `English is missing ${label}`).toBeTruthy()
  }
})

test("every locale defines the lookup keys and drops the retired claims", () => {
  const intlDir = join(process.cwd(), "src/intl")
  const locales = readdirSync(intlDir).filter((dir) =>
    existsSync(join(intlDir, dir, "page-explorer.json"))
  )
  expect(locales).toHaveLength(25)

  for (const locale of locales) {
    const messages = JSON.parse(
      readFileSync(join(intlDir, locale, "page-explorer.json"), "utf8")
    ) as Record<string, string>
    for (const key of PAGE_KEYS) {
      expect(messages[key], `${locale} is missing ${key}`).toBeTruthy()
    }
    for (const key of RETIRED_KEYS) {
      expect(messages, `${locale} still defines ${key}`).not.toHaveProperty(key)
    }
  }
})
