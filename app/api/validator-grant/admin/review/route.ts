import { NextResponse } from "next/server"

import { adminKeyError } from "@/lib/airdrop/adminGuard"
import { hasDatabase } from "@/lib/airdrop/database"
import {
  updateValidatorGrantReview,
  type ValidatorGrantStatusDb,
} from "@/lib/validatorGrant/database"

export const dynamic = "force-dynamic"

const ACTIONS: Record<string, ValidatorGrantStatusDb> = {
  approve: "approved",
  reject: "rejected",
  qualify_t1: "qualified_t1",
  mark_t1_paid: "paid_t1",
  qualify_t2: "qualified_t2",
  mark_t2_paid: "paid_t2",
  disqualify: "disqualified",
}

export async function POST(req: Request): Promise<NextResponse> {
  const authErr = adminKeyError(req)
  if (authErr) return authErr
  if (!hasDatabase()) {
    return NextResponse.json(
      { success: false, code: "system_not_configured" },
      { status: 503 }
    )
  }
  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json(
      { success: false, code: "invalid_request" },
      { status: 400 }
    )
  }
  const id = Number(body.id)
  const action = String(body.action || "").trim()
  const status = ACTIONS[action]
  if (!Number.isInteger(id) || id <= 0 || !status) {
    return NextResponse.json(
      { success: false, code: "invalid_params" },
      { status: 400 }
    )
  }
  const adminNote =
    typeof body.note === "string" ? body.note.trim().slice(0, 2000) : null
  const txHash =
    typeof body.txHash === "string" ? body.txHash.trim().slice(0, 128) : null
  const row = await updateValidatorGrantReview(id, {
    status,
    adminNote,
    tranche1TxHash: status === "paid_t1" ? txHash : null,
    tranche2TxHash: status === "paid_t2" ? txHash : null,
  })
  if (!row) {
    return NextResponse.json(
      { success: false, code: "not_found" },
      { status: 404 }
    )
  }
  return NextResponse.json({ success: true, application: row })
}
