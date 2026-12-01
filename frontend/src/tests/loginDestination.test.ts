import { describe, expect, it } from "vitest"
import { loginDestination } from "../helpers/loginDestination"
import type { CurrentUser } from "../types/currentUser"

const registeredUser: CurrentUser = {
  email: "user@example.com",
  role: "Registered User",
  accountStatus: "Active",
}

const administrator: CurrentUser = { ...registeredUser, role: "Administrator" }

const suspendedUser: CurrentUser = {
  ...registeredUser,
  accountStatus: "Suspended",
}

describe("loginDestination", () => {
  it.each([null, "/plans", "https://evil.example"])(
    "sends a Suspended user to the Account Suspended page whatever returnTo is (%s)",
    (returnTo) => {
      expect(loginDestination(suspendedUser, returnTo)).toBe(
        "/account-suspended",
      )
    },
  )

  it("returns an Active user to a safe returnTo", () => {
    expect(loginDestination(registeredUser, "/plans/3?tab=a")).toBe(
      "/plans/3?tab=a",
    )
    expect(loginDestination(administrator, "/plans")).toBe("/plans")
  })

  it("opens the home page for an Active Registered User without a safe returnTo", () => {
    expect(loginDestination(registeredUser, null)).toBe("/")
    expect(loginDestination(registeredUser, "//evil.example")).toBe("/")
  })

  // Feature 015 spec FR-015, User Story 4.
  it("opens Service status for an Active Administrator without a safe returnTo", () => {
    expect(loginDestination(administrator, null)).toBe("/admin/status")
    expect(loginDestination(administrator, "//evil.example")).toBe(
      "/admin/status",
    )
  })

  it("sends a Suspended Administrator to the Account Suspended page", () => {
    expect(
      loginDestination({ ...administrator, accountStatus: "Suspended" }, null),
    ).toBe("/account-suspended")
  })
})
