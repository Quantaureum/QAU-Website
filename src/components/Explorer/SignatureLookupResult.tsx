import type { ReactNode } from "react"

import { NULL_VALUE } from "@/lib/constants"

/**
 * Static facts about the scheme QAU Mainnet signs with, taken from the chain
 * code: the round-3 CRYSTALS-Dilithium3 parameter set (circl
 * sign/dilithium/mode3: 1,952-byte public key, 3,293-byte signature). It is
 * not the FIPS 204 ML-DSA byte format, so the scheme must not be named ML-DSA.
 */
export const SCHEME_FACTS = [
  { label: "page-explorer-qv-algorithm", value: "CRYSTALS-Dilithium3" },
  { label: "page-explorer-qv-pubkey-size", value: "1,952 bytes" },
  { label: "page-explorer-qv-sig-size", value: "3,293 bytes" },
] as const

/** Message keys this module reads from the "page-explorer" namespace. */
export type SignatureLookupMessageKey =
  | "page-explorer-transaction"
  | "page-explorer-qv-scheme"
  | "page-explorer-qv-result"
  | "page-explorer-qv-not-performed"
  | "page-explorer-status"

export interface SignatureLookupFacts {
  /** Scheme reported by the node, or a placeholder when it reports none. */
  scheme: string
  /** Always the "not yet performed" notice: there is no verified state. */
  verification: string
  status: string
}

/**
 * What the lookup states about a transaction. This site does not perform
 * cryptographic verification, so the scheme is shown exactly as the node
 * reports it (never a default) and the verification row is always the
 * "not yet performed" notice.
 */
export function signatureLookupFacts(
  signatureType: string | null,
  status: string,
  t: (key: "page-explorer-qv-not-performed") => string
): SignatureLookupFacts {
  return {
    scheme: signatureType ?? NULL_VALUE,
    verification: t("page-explorer-qv-not-performed"),
    status,
  }
}

export interface SignatureLookupResultProps {
  /** Pre-rendered link to the transaction page. */
  transactionLink: ReactNode
  /** Scheme reported by the node; null when the node reports none. */
  signatureType: string | null
  status: string
  t: (key: SignatureLookupMessageKey) => string
}

/** Factual read-out of a transaction's signature scheme (no verdict state). */
export function SignatureLookupResult({
  transactionLink,
  signatureType,
  status,
  t,
}: SignatureLookupResultProps) {
  const facts = signatureLookupFacts(signatureType, status, t)
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-sm">
        <tbody>
          <tr className="border-b border-border">
            <td className="p-3 font-medium text-body-medium">
              {t("page-explorer-transaction")}
            </td>
            <td className="p-3 font-mono text-xs">{transactionLink}</td>
          </tr>
          <tr className="border-b border-border">
            <td className="p-3 font-medium text-body-medium">
              {t("page-explorer-qv-scheme")}
            </td>
            <td className="p-3 font-mono">{facts.scheme}</td>
          </tr>
          <tr className="border-b border-border">
            <td className="p-3 font-medium text-body-medium">
              {t("page-explorer-qv-result")}
            </td>
            <td className="p-3 text-body-medium">{facts.verification}</td>
          </tr>
          <tr className="border-b border-border">
            <td className="p-3 font-medium text-body-medium">
              {t("page-explorer-status")}
            </td>
            <td className="p-3">{facts.status}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}
