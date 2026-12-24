/**
 * Airdrop registration signal guard (audit run-05) — DB integration tier.
 *
 * Runs against the LOCAL development Postgres only (host-guarded, fail-closed).
 * Proves that the per-IP cap and the cluster sybil counts are read inside the
 * same advisory-locked transaction as the insert, so a concurrent burst from
 * one IP observes serialized counts, never the same pre-insert snapshot.
 */

import { Pool } from "pg"
import { expect, test } from "@playwright/test"

import {
  createAirdropRegistrationGuarded,
  initAirdropTables,
  rowsOf,
  sql,
} from "@/lib/airdrop/database"

test.describe.configure({ mode: "serial" })

const DATABASE_URL = process.env.DATABASE_URL || ""
const LOCAL_DB =
  /\/\/(?:[^/@]+@)?(localhost|127\.0\.0\.1|\[::1\]|::1)[:/]/.test(
    DATABASE_URL
  ) && DATABASE_URL.length > 0

const RUN = Date.now().toString(16)
const USER_PREFIX = `sigguard-${RUN}-`

let pool: Pool | null = null
let ready = false

async function dbUp(): Promise<boolean> {
  if (!LOCAL_DB) return false
  try {
    pool = new Pool({ connectionString: DATABASE_URL })
    await pool.query("SELECT 1")
    return true
  } catch {
    return false
  }
}

test.beforeAll(async () => {
  ready = await dbUp()
  if (!ready) return
  await initAirdropTables()
})

test.afterAll(async () => {
  if (ready) {
    await pool?.query(
      `DELETE FROM airdrop_registrations WHERE user_id LIKE '${USER_PREFIX}%'`
    )
  }
  await pool?.end()
})

function skipIfNoDb(): void {
  test.skip(
    !ready,
    "local Postgres unavailable (CI path) — integration proof runs in the dev dry-run"
  )
}

async function nonRejectedCount(): Promise<number> {
  const rows = rowsOf<{ n: number }>(
    await sql`
      SELECT COUNT(*)::int AS n FROM airdrop_registrations WHERE status <> 'rejected'
    `
  )
  return Number(rows[0].n)
}

test.describe("run-05: registration signal counts are serialized with insert", () => {
  test("a concurrent burst from one IP gets distinct signal counts and the per-IP cap holds", async () => {
    skipIfNoDb()
    const before = await nonRejectedCount()
    const maxSlots = before + 50
    const maxPerIp = 2
    const attempts = 6

    const rand = Math.floor(Math.random() * 0xffffff)
    const a = (rand >> 16) & 0xff
    const b = (rand >> 8) & 0xff
    const c = rand & 0xff
    const ip = `10.${a}.${b}.${c}`
    const subnet = `10.${a}.${b}.0/24`
    const domain = `sigguard-${RUN}.example`
    const addrPrefix = RUN.slice(-4).padStart(4, "0")

    const results = await Promise.all(
      Array.from({ length: attempts }, (_, i) => {
        const suffix = `${i}${RUN}`.padEnd(36, "a").slice(0, 36)
        return createAirdropRegistrationGuarded({
          userId: `${USER_PREFIX}u${i}`,
          email: `${USER_PREFIX}u${i}@${domain}`,
          walletAddress: `0x${addrPrefix}${suffix}`,
          ipAddress: ip,
          ipPrefix24: subnet,
          addressPrefix: addrPrefix,
          emailDomain: domain,
          amount: 50,
          xHandle: null,
          socialStatus: "skipped",
          maxSlots,
          maxPerIp,
        })
      })
    )
    const created = results.filter(
      (r): r is NonNullable<typeof r> => r !== null
    )
    expect(created.length).toBe(attempts)

    // The per-IP cap admits at most maxPerIp non-rejected rows.
    const nonRejected = created.filter(
      (r) => r.registration.status !== "rejected"
    )
    expect(nonRejected.length).toBe(maxPerIp)
    for (const r of created) {
      if (r.registration.status === "rejected") {
        expect(r.rejectedByIp).toBe(true)
        expect(r.registration.note || "").toContain("auto-flagged")
      } else {
        expect(r.rejectedByIp).toBe(false)
      }
    }

    // Every request observed the counts committed before it: consecutive,
    // non-overlapping values (the pre-fix code returned all zeros here).
    for (const key of [
      "sameIp",
      "sameSubnet",
      "sameEmailDomain",
      "sameAddrPrefix",
    ] as const) {
      const values = created.map((r) => r.signals[key]).sort((x, y) => x - y)
      expect(values).toEqual(
        Array.from({ length: attempts }, (_, i) => values[0] + i)
      )
    }
    // This run's unique IP/subnet/domain start at zero.
    for (const key of ["sameIp", "sameSubnet", "sameEmailDomain"] as const) {
      const values = created.map((r) => r.signals[key]).sort((x, y) => x - y)
      expect(values[0]).toBe(0)
    }

    const mine = rowsOf<{ n: number }>(
      await sql`
        SELECT COUNT(*)::int AS n FROM airdrop_registrations
        WHERE user_id LIKE ${USER_PREFIX + "%"} AND status <> 'rejected'
      `
    )
    expect(Number(mine[0].n)).toBe(maxPerIp)
  })
})
