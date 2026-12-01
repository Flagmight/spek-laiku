import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { jsonResponse, renderApp, stubFetch } from "./renderApp"

const signedInUser = {
  email: "user@example.com",
  role: "Registered User",
  accountStatus: "Active",
}

function navigation() {
  return within(screen.getByRole("navigation", { name: "Main" }))
}

describe("top navigation", () => {
  it("shows Home, Log in and Register to a visitor", async () => {
    stubFetch(() => jsonResponse(401))
    renderApp("/")

    expect(
      await navigation().findByRole("link", { name: "Register" }),
    ).toHaveAttribute("href", "/register")
    expect(navigation().getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login",
    )
    expect(navigation().getByRole("link", { name: "Home" })).toHaveAttribute(
      "href",
      "/",
    )
    expect(
      navigation()
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Home", "Create plan", "Log in", "Register"])
  })

  it("shows Home, Create plan, My plans and Account to a signed-in Active Registered User", async () => {
    const fetchMock = stubFetch(() => jsonResponse(200, signedInUser))
    renderApp("/")

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await screen.findByRole("heading", { level: 1 })

    expect(
      navigation()
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["Home", "Create plan", "My plans", "Account"])
    expect(
      navigation().getByRole("link", { name: "My plans" }),
    ).toHaveAttribute("href", "/plans")
    expect(navigation().getByRole("link", { name: "Account" })).toHaveAttribute(
      "href",
      "/account",
    )
  })

  it("does not show Log in or Register while the signed-in state is loading", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => {})),
    )
    renderApp("/")

    expect(navigation().queryByRole("link", { name: "Register" })).toBeNull()
    expect(navigation().queryByRole("link", { name: "Log in" })).toBeNull()
  })

  it("hides Log in and Register after logging in", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((path: string) =>
        Promise.resolve(
          path === "/api/auth/login"
            ? jsonResponse(200, signedInUser)
            : // Home asks for the saved plans after login (feature 010); none here.
              path === "/api/plans"
              ? jsonResponse(200, [])
              : jsonResponse(401),
        ),
      ),
    )
    const user = userEvent.setup()
    renderApp("/login")
    await user.type(await screen.findByLabelText("Email"), "user@example.com")
    await user.type(screen.getByLabelText("Password"), "Password123!")
    expect(navigation().getByRole("link", { name: "Log in" })).toBeVisible()

    await user.click(screen.getByRole("button", { name: "Log in" }))

    await vi.waitFor(() =>
      expect(navigation().getAllByRole("link")).toHaveLength(4),
    )
    expect(navigation().getByRole("link", { name: "Home" })).toBeInTheDocument()
    expect(
      navigation().getByRole("link", { name: "Create plan" }),
    ).toBeInTheDocument()
    expect(
      navigation().getByRole("link", { name: "My plans" }),
    ).toBeInTheDocument()
  })

  it("marks the current page", async () => {
    stubFetch(() => jsonResponse(401))
    renderApp("/register")

    expect(
      await navigation().findByRole("link", { name: "Register" }),
    ).toHaveAttribute("aria-current", "page")
    expect(
      navigation().getByRole("link", { name: "Home" }),
    ).not.toHaveAttribute("aria-current")
  })

  it("hides Register after a successful registration", async () => {
    let signedIn = false
    vi.stubGlobal(
      "fetch",
      vi.fn((path: string) => {
        // Home asks for an Active Registered User's saved plans (feature 010); none here.
        if (path === "/api/plans") {
          return Promise.resolve(jsonResponse(200, []))
        }

        if (path === "/api/registration") {
          signedIn = true
          return Promise.resolve(jsonResponse(201, {}))
        }

        return Promise.resolve(
          signedIn ? jsonResponse(200, signedInUser) : jsonResponse(401),
        )
      }),
    )
    const user = userEvent.setup()
    renderApp("/register")
    await user.type(await screen.findByLabelText("Email"), "user@example.com")
    await user.type(screen.getByLabelText("Password"), "Password123!")
    await user.type(screen.getByLabelText("Confirm password"), "Password123!")
    expect(navigation().getByRole("link", { name: "Register" })).toBeVisible()

    await user.click(screen.getByRole("button", { name: "Create account" }))

    await screen.findByText("✓ Success: Account created.")
    await vi.waitFor(() =>
      expect(navigation().queryByRole("link", { name: "Register" })).toBeNull(),
    )
  })
})

describe("top navigation for administrators", () => {
  it("shows Home, Service status, Categories, Users and Log out to an Active Administrator", async () => {
    stubFetch(() =>
      jsonResponse(200, { ...signedInUser, role: "Administrator" }),
    )
    renderApp("/")

    expect(
      await navigation().findByRole("link", { name: "Categories" }),
    ).toHaveAttribute("href", "/admin/categories")
    expect(
      navigation()
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Home", "Service status", "Categories", "Users", "Log out"])
    // Service status comes first (feature 015 spec FR-001).
    expect(
      navigation().getByRole("link", { name: "Service status" }),
    ).toHaveAttribute("href", "/admin/status")
    // Users comes right after Categories (feature 014 spec FR-016).
    expect(navigation().getByRole("link", { name: "Users" })).toHaveAttribute(
      "href",
      "/admin/users",
    )
  })

  it.each([
    ["a visitor", 401, undefined],
    ["an Active Registered User", 200, signedInUser],
    [
      "a Suspended Registered User",
      200,
      { ...signedInUser, accountStatus: "Suspended" },
    ],
    [
      "a Suspended Administrator",
      200,
      { ...signedInUser, role: "Administrator", accountStatus: "Suspended" },
    ],
  ])(
    "does not show Service status, Categories or Users to %s",
    async (_caller, status, body) => {
      stubFetch(() => jsonResponse(status, body))
      renderApp("/")

      await screen.findByRole("heading", { level: 1 })
      await vi.waitFor(() =>
        expect(
          navigation().queryByRole("link", { name: /^(Register|Log out)$/ }) ??
            navigation().queryByRole("button", { name: "Log out" }),
        ).not.toBeNull(),
      )
      expect(
        navigation().queryByRole("link", { name: "Categories" }),
      ).toBeNull()
      expect(navigation().queryByRole("link", { name: "Users" })).toBeNull()
      expect(
        navigation().queryByRole("link", { name: "Service status" }),
      ).toBeNull()
    },
  )
})

describe("Create plan in the navigation", () => {
  it("takes a visitor to the Plan setup page", async () => {
    stubFetch(() => jsonResponse(401))
    const user = userEvent.setup()
    renderApp("/")

    const createPlan = await navigation().findByRole("link", {
      name: "Create plan",
    })
    expect(createPlan).toHaveAttribute("href", "/plan/setup")
    await user.click(createPlan)

    expect(
      await screen.findByRole("heading", { level: 1, name: "Plan setup" }),
    ).toBeInTheDocument()
    expect(createPlan).toHaveAttribute("aria-current", "page")
  })
})

describe("Create plan by role", () => {
  it.each([
    ["an Active Registered User", { ...signedInUser }, true],
    [
      "a Suspended Registered User",
      { ...signedInUser, accountStatus: "Suspended" },
      false,
    ],
    [
      "an Active Administrator",
      { ...signedInUser, role: "Administrator" },
      false,
    ],
    [
      "a Suspended Administrator",
      { ...signedInUser, role: "Administrator", accountStatus: "Suspended" },
      false,
    ],
  ])("is shown to %s: %s", async (_who, user, shown) => {
    stubFetch(() => jsonResponse(200, user))
    renderApp("/")

    await navigation().findByRole("link", { name: "Home" })
    await vi.waitFor(() =>
      expect(
        navigation().queryByRole("button", { name: "Log out" }),
      ).not.toBeNull(),
    )

    expect(
      navigation().queryByRole("link", { name: "Create plan" }) !== null,
    ).toBe(shown)
  })
})

// Feature 010 spec FR-014: My plans is shown to Active Registered Users only.
describe("My plans by role", () => {
  it.each([
    ["an Active Registered User", { ...signedInUser }, true],
    [
      "a Suspended Registered User",
      { ...signedInUser, accountStatus: "Suspended" },
      false,
    ],
    [
      "an Active Administrator",
      { ...signedInUser, role: "Administrator" },
      false,
    ],
    [
      "a Suspended Administrator",
      { ...signedInUser, role: "Administrator", accountStatus: "Suspended" },
      false,
    ],
  ])("is shown to %s: %s", async (_who, user, shown) => {
    stubFetch(() => jsonResponse(200, user))
    renderApp("/")

    await vi.waitFor(() =>
      expect(
        navigation().queryByRole("button", { name: "Log out" }),
      ).not.toBeNull(),
    )

    expect(
      navigation().queryByRole("link", { name: "My plans" }) !== null,
    ).toBe(shown)
  })

  it("is not shown to a Visitor", async () => {
    stubFetch(() => jsonResponse(401))
    renderApp("/")

    await navigation().findByRole("link", { name: "Log in" })

    expect(navigation().queryByRole("link", { name: "My plans" })).toBeNull()
  })
})

// Feature 016 spec FR-010: Account is shown to Active Registered Users only, right after My plans.
describe("Account by role", () => {
  it("is shown right after My plans to an Active Registered User and opens the Account page", async () => {
    stubFetch(() => jsonResponse(200, signedInUser))
    renderApp("/")

    const account = await navigation().findByRole("link", { name: "Account" })

    expect(account).toHaveAttribute("href", "/account")
    const names = navigation()
      .getAllByRole("link")
      .map((link) => link.textContent)
    expect(names.indexOf("Account")).toBe(names.indexOf("My plans") + 1)
  })

  it.each([
    [
      "a Suspended Registered User",
      { ...signedInUser, accountStatus: "Suspended" },
    ],
    ["an Active Administrator", { ...signedInUser, role: "Administrator" }],
    [
      "a Suspended Administrator",
      { ...signedInUser, role: "Administrator", accountStatus: "Suspended" },
    ],
  ])("is not shown to %s", async (_who, user) => {
    stubFetch(() => jsonResponse(200, user))
    renderApp("/")

    await vi.waitFor(() =>
      expect(
        navigation().queryByRole("button", { name: "Log out" }),
      ).not.toBeNull(),
    )

    expect(navigation().queryByRole("link", { name: "Account" })).toBeNull()
  })

  it("is not shown to a Visitor", async () => {
    stubFetch(() => jsonResponse(401))
    renderApp("/")

    await navigation().findByRole("link", { name: "Log in" })

    expect(navigation().queryByRole("link", { name: "Account" })).toBeNull()
  })
})
