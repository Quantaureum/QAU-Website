import { expect, test } from "@playwright/test"

import { tryIssueOAuthState } from "@/lib/oauth/state"

test("one client cannot hold more than its share of pending OAuth states", () => {
  const now = 2_000_000_000_000
  const issued: Array<string | null> = []
  for (let i = 0; i < 20; i += 1) {
    issued.push(tryIssueOAuthState("en", now, "203.0.113.5"))
  }
  expect(issued.filter(Boolean).length).toBe(8)
  // A different client is unaffected by the first client's cap.
  expect(tryIssueOAuthState("en", now, "203.0.113.6")).toBeTruthy()
})
