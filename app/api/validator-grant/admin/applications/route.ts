import { NextResponse } from "next/server"

import { adminKeyError } from "@/lib/airdrop/adminGuard"
import { hasDatabase } from "@/lib/airdrop/database"
import { listValidatorGrantApplications } from "@/lib/validatorGrant/database"

export const dynamic = "force-dynamic"

export async function GET(req: Request): Promise<NextResponse> {
  const authErr = adminKeyError(req)
  if (authErr) return authErr
  if (!hasDatabase()) {
    return NextResponse.json(
      { success: false, code: "system_not_configured" },
      { status: 503 }
    )
  }
  const applications = await listValidatorGrantApplications()
  return NextResponse.json({ success: true, applications })
}
