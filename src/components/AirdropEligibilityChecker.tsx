"use client"

/**
 * GitHub eligibility checker (client-side only).
 *
 * Pure frontend: the browser calls the public api.github.com user endpoint,
 * compares `created_at` against the one-year rule and shows the result.
 * Nothing is stored or sent anywhere (the lookup cache lives in module
 * memory for a few minutes to soften GitHub's 60 req/h per-IP limit).
 */

import { useState } from "react"
import { useTranslations } from "next-intl"

import { trackCustomEvent } from "@/lib/utils/matomo"

import {
  daysUntilGithubEligible,
  isGithubAgeEligible,
} from "@/lib/airdrop/conversion"

type Result =
  | { kind: "eligible" }
  | { kind: "too_young"; days: number }
  | { kind: "not_found" }
  | { kind: "rate_limited" }
  | { kind: "error" }

const CACHE_TTL_MS = 10 * 60 * 1_000
const cache = new Map<string, { at: number; result: Result }>()

export function AirdropEligibilityChecker() {
  const t = useTranslations("page-airdrop")
  const [username, setUsername] = useState("")
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)

  const lookup = async (rawName: string) => {
    const name = rawName.trim()
    if (!name) return
    const cached = cache.get(name.toLowerCase())
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      setResult(cached.result)
      return
    }
    setBusy(true)
    setResult(null)
    try {
      const res = await fetch(
        `https://api.github.com/users/${encodeURIComponent(name)}`,
        { headers: { Accept: "application/vnd.github+json" } }
      )
      let result: Result
      if (res.status === 404) {
        result = { kind: "not_found" }
      } else if (res.status === 403 || res.status === 429) {
        result = { kind: "rate_limited" }
      } else if (!res.ok) {
        result = { kind: "error" }
      } else {
        const data = (await res.json()) as { created_at?: string }
        const eligible = isGithubAgeEligible(data.created_at ?? null)
        if (eligible === null) {
          result = { kind: "error" }
        } else if (eligible) {
          result = { kind: "eligible" }
        } else {
          result = {
            kind: "too_young",
            days: daysUntilGithubEligible(data.created_at ?? ""),
          }
        }
      }
      cache.set(name.toLowerCase(), { at: Date.now(), result })
      setResult(result)
      trackCustomEvent({
        eventCategory: "airdrop-checker",
        eventAction: "lookup",
        eventName: result.kind,
      })
    } catch {
      setResult({ kind: "error" })
      trackCustomEvent({
        eventCategory: "airdrop-checker",
        eventAction: "lookup",
        eventName: "error",
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      id="github-age-checker"
      className="w-full max-w-2xl rounded-2xl border p-6"
    >
      <h2 className="text-lg font-bold">{t("ui-checker-title")}</h2>
      <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
        {t("ui-checker-desc")}
      </p>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void lookup(username)
        }}
      >
        <input
          className="min-w-0 flex-1 rounded border px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none"
          placeholder={t("ui-checker-placeholder")}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          aria-label={t("ui-checker-placeholder")}
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {t("ui-checker-cta")}
        </button>
      </form>
      {result && (
        <p className="mt-3 text-sm" role="status">
          {result.kind === "eligible" && t("ui-checker-eligible")}
          {result.kind === "too_young" &&
            t("ui-checker-too-young", { days: result.days })}
          {result.kind === "not_found" && t("ui-checker-not-found")}
          {result.kind === "rate_limited" && t("ui-checker-rate-limited")}
          {result.kind === "error" && t("ui-checker-error")}
        </p>
      )}
    </div>
  )
}
