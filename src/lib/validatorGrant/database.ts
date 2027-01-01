import { hasDatabase, rowsOf, sql } from "@/lib/airdrop/database"

export interface ValidatorGrantApplication {
  id: number
  uid: string
  validator_address: string
  payout_address: string
  country_code: string
  country_name: string
  node_endpoint: string
  cores: number
  ram_gb: number
  storage_gb: number
  bandwidth_mbps: number
  sync_mode: string
  contact_email: string
  contact_telegram: string | null
  contact_github: string | null
  notes: string | null
  applicant_ip: string | null
  turnstile_degraded: boolean
  status: ValidatorGrantStatusDb
  admin_note: string | null
  tranche1_tx_hash: string | null
  tranche2_tx_hash: string | null
  tranche1_paid_at: string | null
  tranche2_paid_at: string | null
  created_at: string
  updated_at: string
}

export type ValidatorGrantStatusDb =
  | "submitted"
  | "approved"
  | "rejected"
  | "qualified_t1"
  | "paid_t1"
  | "qualified_t2"
  | "paid_t2"
  | "disqualified"

export interface ValidatorGrantTracking {
  validator_address: string
  first_seen_at: string
  first_active_at: string | null
  last_seen_at: string
  last_active: boolean
  slashed: boolean
  streak_start: string | null
  active_streak_seconds: number
  last_stake: string | null
  updated_at: string
}

export interface ValidatorGrantApplicationWithTracking
  extends ValidatorGrantApplication {
  first_active_at?: string | null
  last_active?: boolean | null
  slashed?: boolean | null
  streak_start?: string | null
  active_streak_seconds?: number | null
  tracking_updated_at?: string | null
}

export interface CreateValidatorGrantInput {
  uid: string
  validatorAddress: string
  payoutAddress: string
  countryCode: string
  countryName: string
  nodeEndpoint: string
  cores: number
  ramGb: number
  storageGb: number
  bandwidthMbps: number
  syncMode: string
  contactEmail: string
  contactTelegram: string | null
  contactGithub: string | null
  notes: string | null
  applicantIp: string
  turnstileDegraded: boolean
}

let initPromise: Promise<void> | null = null

/** Idempotent schema bootstrap for the validator grant program. */
export function initValidatorGrantTables(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS validator_grant_applications (
          id SERIAL PRIMARY KEY,
          uid VARCHAR(64) UNIQUE NOT NULL,
          validator_address VARCHAR(66) UNIQUE NOT NULL,
          payout_address VARCHAR(128) NOT NULL,
          country_code VARCHAR(2) NOT NULL,
          country_name VARCHAR(100) NOT NULL,
          node_endpoint VARCHAR(255) NOT NULL,
          cores INTEGER NOT NULL,
          ram_gb INTEGER NOT NULL,
          storage_gb INTEGER NOT NULL,
          bandwidth_mbps INTEGER NOT NULL,
          sync_mode VARCHAR(16) NOT NULL DEFAULT 'full',
          contact_email VARCHAR(255) NOT NULL,
          contact_telegram VARCHAR(100),
          contact_github VARCHAR(100),
          notes TEXT,
          applicant_ip VARCHAR(64),
          turnstile_degraded BOOLEAN NOT NULL DEFAULT FALSE,
          status VARCHAR(24) NOT NULL DEFAULT 'submitted',
          admin_note TEXT,
          tranche1_tx_hash VARCHAR(128),
          tranche2_tx_hash VARCHAR(128),
          tranche1_paid_at TIMESTAMP,
          tranche2_paid_at TIMESTAMP,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `
      await sql`
        CREATE INDEX IF NOT EXISTS idx_validator_grant_country
        ON validator_grant_applications (country_code)
      `
      await sql`
        CREATE INDEX IF NOT EXISTS idx_validator_grant_status
        ON validator_grant_applications (status)
      `
      await sql`
        CREATE TABLE IF NOT EXISTS validator_grant_tracking (
          validator_address VARCHAR(66) PRIMARY KEY,
          first_seen_at TIMESTAMP NOT NULL,
          first_active_at TIMESTAMP,
          last_seen_at TIMESTAMP NOT NULL,
          last_active BOOLEAN NOT NULL DEFAULT FALSE,
          slashed BOOLEAN NOT NULL DEFAULT FALSE,
          streak_start TIMESTAMP,
          active_streak_seconds BIGINT NOT NULL DEFAULT 0,
          last_stake VARCHAR(80),
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `
    })().catch((err) => {
      initPromise = null
      throw err
    })
  }
  return initPromise
}

export async function findValidatorGrantByValidator(
  validatorAddress: string
): Promise<ValidatorGrantApplication | null> {
  await initValidatorGrantTables()
  const rows = rowsOf<ValidatorGrantApplication>(
    await sql`SELECT * FROM validator_grant_applications
              WHERE lower(validator_address) = lower(${validatorAddress}) LIMIT 1`
  )
  return rows[0] ?? null
}

export async function createValidatorGrantApplication(
  input: CreateValidatorGrantInput
): Promise<ValidatorGrantApplication> {
  await initValidatorGrantTables()
  const rows = rowsOf<ValidatorGrantApplication>(
    await sql`
      INSERT INTO validator_grant_applications (
        uid, validator_address, payout_address, country_code, country_name,
        node_endpoint, cores, ram_gb, storage_gb, bandwidth_mbps, sync_mode,
        contact_email, contact_telegram, contact_github, notes, applicant_ip,
        turnstile_degraded
      ) VALUES (
        ${input.uid}, ${input.validatorAddress.toLowerCase()}, ${input.payoutAddress},
        ${input.countryCode}, ${input.countryName}, ${input.nodeEndpoint},
        ${input.cores}, ${input.ramGb}, ${input.storageGb}, ${input.bandwidthMbps},
        ${input.syncMode}, ${input.contactEmail}, ${input.contactTelegram},
        ${input.contactGithub}, ${input.notes}, ${input.applicantIp},
        ${input.turnstileDegraded}
      )
      RETURNING *
    `
  )
  return rows[0]
}

export async function listValidatorGrantApplications(): Promise<
  ValidatorGrantApplicationWithTracking[]
> {
  await initValidatorGrantTables()
  return rowsOf<ValidatorGrantApplicationWithTracking>(
    await sql`
      SELECT a.*,
             t.first_active_at,
             t.last_active,
             t.slashed,
             t.streak_start,
             t.active_streak_seconds,
             t.updated_at AS tracking_updated_at
      FROM validator_grant_applications a
      LEFT JOIN validator_grant_tracking t
        ON lower(t.validator_address) = lower(a.validator_address)
      ORDER BY a.created_at DESC
    `
  )
}

export async function listValidatorGrantWinners(): Promise<
  ValidatorGrantApplication[]
> {
  await initValidatorGrantTables()
  return rowsOf<ValidatorGrantApplication>(
    await sql`
      SELECT * FROM validator_grant_applications
      WHERE status IN ('qualified_t1','paid_t1','qualified_t2','paid_t2','disqualified')
      ORDER BY updated_at DESC
    `
  )
}

export async function countValidatorGrantApplications(): Promise<{
  total: number
  active: number
}> {
  await initValidatorGrantTables()
  const rows = rowsOf<{ total: number; active: number }>(
    await sql`
      SELECT COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status NOT IN ('rejected','disqualified'))::int AS active
      FROM validator_grant_applications
    `
  )
  return rows[0] ?? { total: 0, active: 0 }
}

export async function updateValidatorGrantReview(
  id: number,
  patch: {
    status: ValidatorGrantStatusDb
    adminNote?: string | null
    tranche1TxHash?: string | null
    tranche2TxHash?: string | null
  }
): Promise<ValidatorGrantApplication | null> {
  await initValidatorGrantTables()
  const now = new Date()
  const rows = rowsOf<ValidatorGrantApplication>(
    await sql`
      UPDATE validator_grant_applications SET
        status = ${patch.status},
        admin_note = COALESCE(${patch.adminNote ?? null}, admin_note),
        tranche1_tx_hash = COALESCE(${patch.tranche1TxHash ?? null}, tranche1_tx_hash),
        tranche2_tx_hash = COALESCE(${patch.tranche2TxHash ?? null}, tranche2_tx_hash),
        tranche1_paid_at = CASE WHEN ${patch.status} = 'paid_t1' AND tranche1_paid_at IS NULL THEN ${now} ELSE tranche1_paid_at END,
        tranche2_paid_at = CASE WHEN ${patch.status} = 'paid_t2' AND tranche2_paid_at IS NULL THEN ${now} ELSE tranche2_paid_at END,
        updated_at = ${now}
      WHERE id = ${id}
      RETURNING *
    `
  )
  return rows[0] ?? null
}

export { hasDatabase }
