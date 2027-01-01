"use client"

import { FormEvent, useEffect, useState } from "react"
import { useTranslations } from "next-intl"

import TurnstileWidget from "@/components/TurnstileWidget"

import type { CountryOption } from "@/lib/validatorGrant/countries"

interface ApiResponse {
  success?: boolean
  code?: string
  uid?: string
  countriesFilled?: number
  config?: { maxValidators?: number }
}

export default function ValidatorGrantForm({
  countries,
}: {
  countries: CountryOption[]
}) {
  const t = useTranslations("page-validator-grant")
  const [turnstileToken, setTurnstileToken] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [successUid, setSuccessUid] = useState("")
  const [filled, setFilled] = useState<number | null>(null)
  const [maxSlots, setMaxSlots] = useState(100)
  const [ack, setAck] = useState(false)

  useEffect(() => {
    fetch("/api/validator-grant/status/")
      .then((r) => r.json())
      .then((d: ApiResponse) => {
        if (typeof d.countriesFilled === "number") setFilled(d.countriesFilled)
        if (d.config?.maxValidators) setMaxSlots(d.config.maxValidators)
      })
      .catch(() => undefined)
  }, [])

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError("")
    setSuccessUid("")
    if (!ack) {
      setError(t("error-ack-required"))
      return
    }
    const form = new FormData(e.currentTarget)
    const payload = {
      validatorAddress: String(form.get("validatorAddress") || ""),
      payoutAddress: String(form.get("payoutAddress") || ""),
      countryCode: String(form.get("countryCode") || ""),
      nodeEndpoint: String(form.get("nodeEndpoint") || ""),
      cores: Number(form.get("cores") || 0),
      ramGb: Number(form.get("ramGb") || 0),
      storageGb: Number(form.get("storageGb") || 0),
      bandwidthMbps: Number(form.get("bandwidthMbps") || 0),
      syncMode: "full",
      contactEmail: String(form.get("contactEmail") || ""),
      contactTelegram: String(form.get("contactTelegram") || ""),
      contactGithub: String(form.get("contactGithub") || ""),
      notes: String(form.get("notes") || ""),
      turnstileToken,
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/validator-grant/apply/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = (await res.json()) as ApiResponse
      if (res.ok && data.success && data.uid) {
        setSuccessUid(data.uid)
        return
      }
      const code = data.code || "generic"
      const known = [
        "invalid_validator_address",
        "invalid_payout_address",
        "invalid_country",
        "invalid_node_endpoint",
        "specs_below_minimum",
        "sync_mode_not_full",
        "invalid_email",
        "already_applied",
        "captcha_failed",
        "system_not_configured",
        "invalid_request",
        "server_error",
      ]
      setError(known.includes(code) ? t(`error-${code}`) : t("error-generic"))
    } catch {
      setError(t("error-generic"))
    } finally {
      setSubmitting(false)
    }
  }

  if (successUid) {
    return (
      <div className="mt-4 rounded-2xl border border-green-500 bg-green-50 p-5 text-sm dark:bg-green-950/30">
        <p className="font-bold">{t("success-title")}</p>
        <p className="mt-2">{t("success-body", { uid: successUid })}</p>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 grid gap-4">
      {filled !== null && (
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {t("status-claimed", { filled, max: maxSlots })}
        </p>
      )}

      <label className="grid gap-1 text-sm">
        <span>{t("f-validator-label")}</span>
        <input
          name="validatorAddress"
          required
          placeholder="0x..."
          pattern="^0x[a-fA-F0-9]{40}$"
          className="rounded border px-3 py-2 dark:bg-gray-900"
        />
        <span className="text-xs text-gray-500">{t("f-validator-hint")}</span>
      </label>

      <label className="grid gap-1 text-sm">
        <span>{t("f-payout-label")}</span>
        <input
          name="payoutAddress"
          required
          placeholder="QAU... or 0x..."
          className="rounded border px-3 py-2 dark:bg-gray-900"
        />
        <span className="text-xs text-gray-500">{t("f-payout-hint")}</span>
      </label>

      <label className="grid gap-1 text-sm">
        <span>{t("f-country-label")}</span>
        <select
          name="countryCode"
          required
          defaultValue=""
          className="rounded border px-3 py-2 dark:bg-gray-900"
        >
          <option value="" disabled>
            {t("f-country-placeholder")}
          </option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} ({c.code})
            </option>
          ))}
        </select>
      </label>

      <label className="grid gap-1 text-sm">
        <span>{t("f-endpoint-label")}</span>
        <input
          name="nodeEndpoint"
          required
          placeholder="node.example.com:9000"
          className="rounded border px-3 py-2 dark:bg-gray-900"
        />
        <span className="text-xs text-gray-500">{t("f-endpoint-hint")}</span>
      </label>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="grid gap-1 text-sm">
          <span>{t("f-cores-label")}</span>
          <input
            name="cores"
            type="number"
            min={8}
            defaultValue={8}
            required
            className="rounded border px-3 py-2 dark:bg-gray-900"
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span>{t("f-ram-label")}</span>
          <input
            name="ramGb"
            type="number"
            min={16}
            defaultValue={16}
            required
            className="rounded border px-3 py-2 dark:bg-gray-900"
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span>{t("f-storage-label")}</span>
          <input
            name="storageGb"
            type="number"
            min={1024}
            defaultValue={1024}
            required
            className="rounded border px-3 py-2 dark:bg-gray-900"
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span>{t("f-bandwidth-label")}</span>
          <input
            name="bandwidthMbps"
            type="number"
            min={100}
            defaultValue={100}
            required
            className="rounded border px-3 py-2 dark:bg-gray-900"
          />
        </label>
      </div>

      <label className="grid gap-1 text-sm">
        <span>{t("f-email-label")}</span>
        <input
          name="contactEmail"
          type="email"
          required
          className="rounded border px-3 py-2 dark:bg-gray-900"
        />
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          <span>{t("f-telegram-label")}</span>
          <input
            name="contactTelegram"
            className="rounded border px-3 py-2 dark:bg-gray-900"
          />
        </label>
        <label className="grid gap-1 text-sm">
          <span>{t("f-github-label")}</span>
          <input
            name="contactGithub"
            className="rounded border px-3 py-2 dark:bg-gray-900"
          />
        </label>
      </div>
      <label className="grid gap-1 text-sm">
        <span>{t("f-notes-label")}</span>
        <textarea
          name="notes"
          rows={3}
          maxLength={2000}
          className="rounded border px-3 py-2 dark:bg-gray-900"
        />
      </label>

      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={ack}
          onChange={(e) => setAck(e.target.checked)}
        />
        <span>{t("f-ack-label")}</span>
      </label>

      <TurnstileWidget onChange={setTurnstileToken} />

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="rounded bg-blue-600 px-4 py-2 font-bold text-white disabled:opacity-50"
      >
        {submitting ? t("f-submitting") : t("f-submit")}
      </button>
      <p className="text-xs text-gray-500">{t("f-privacy-note")}</p>
    </form>
  )
}
