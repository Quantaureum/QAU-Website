import { expect, test } from "@playwright/test"

import { consumeOAuthState, tryIssueOAuthState } from "@/lib/oauth/state"

test("pending OAuth state table refuses flood instead of evicting live states", () => {
  const now = 2_000_000_000_000
  const issued: string[] = []
  const first = tryIssueOAuthState("en", now)
  expect(first).toBeTruthy()
  issued.push(first as string)

  // Fill the remaining capacity (the table caps at 5000 entries).
  for (let i = 0; i < 4999; i += 1) {
    const state = tryIssueOAuthState("en", now)
    expect(state).toBeTruthy()
    issued.push(state as string)
  }
  expect(tryIssueOAuthState("en", now)).toBeNull()

  // The first live state must still validate after the flood is refused.
  expect(consumeOAuthState(first as string, first as string, now + 1000)).toBe(
    "en"
  )

  // Cleanup: consume every issued state so the module-global table does not
  // leak into other test files sharing this worker.
  for (const state of issued) {
    consumeOAuthState(state, state, now + 1000)
  }
})
