import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import type { CurrentUser } from "../types/currentUser"
import type {
  ServiceCheck,
  ServiceErrorEntry,
  ServiceErrorList,
  ServiceFailure,
  ServiceStatus,
} from "../types/serviceStatus"
import type { RecordedRequest } from "./renderApp"
import {
  jsonResponse,
  renderAppWithLocation,
  routeFetch,
  signedInUser,
} from "./renderApp"

type Handler = (request: RecordedRequest) => Response | Promise<Response>

const statusRoute = "GET /api/admin/service-status"
const errorsRoute = "GET /api/admin/service-errors"

const forecastError: ServiceErrorEntry = {
  occurredAt: "2026-11-30T12:05:00Z",
  service: "forecast",
  server: null,
  kind: "unexpectedStatus",
  statusCode: 503,
}

const mapError: ServiceErrorEntry = {
  occurredAt: "2026-11-29T18:20:00Z",
  service: "mapData",
  server: "main",
  kind: "timeout",
  statusCode: null,
}

function errorList(errors: ServiceErrorEntry[], total = errors.length) {
  return { total, errors } satisfies ServiceErrorList
}

function render(
  handlers: Record<string, Handler> = {},
  me: () => CurrentUser = () => signedInUser("Administrator"),
) {
  const routes = routeFetch({
    "GET /api/auth/me": () => jsonResponse(200, me()),
    // The live check is answered in its own tests.
    [statusRoute]: () => new Promise<Response>(() => {}),
    [errorsRoute]: () => jsonResponse(200, errorList([])),
    ...handlers,
  })
  return { ...renderAppWithLocation("/admin/status"), ...routes }
}

function section(name: string) {
  return within(screen.getByRole("region", { name }))
}

// The Service status page (feature 015 spec FR-001, FR-016).
describe("ServiceStatusPage", () => {
  it("has one heading and the tab title", async () => {
    render()

    expect(
      await screen.findByRole("heading", { level: 1, name: "Service status" }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    expect(document.title).toBe("Service status - Spėk laiku")
  })
})

// Feature 015 spec User Story 2, FR-008.
describe("ServiceStatusPage: Recent errors", () => {
  it("announces the loading text", async () => {
    render({ [errorsRoute]: () => new Promise<Response>(() => {}) })

    const recent = await screen.findByRole("region", { name: "Recent errors" })
    expect(within(recent).getByRole("status")).toHaveTextContent(
      "Loading recent errors…",
    )
  })

  it("lists the errors newest first, with Lithuanian times, services, servers and reasons", async () => {
    render({
      [errorsRoute]: () =>
        jsonResponse(200, errorList([forecastError, mapError])),
    })

    const table = await screen.findByRole("table", {
      name: "Recent service errors",
    })
    const rows = within(table).getAllByRole("row").slice(1)
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByRole("rowheader")).toHaveTextContent(
      "Mon 30 Nov 2026 at 14:05",
    )
    expect(rows[0]).toHaveTextContent("Service: Weather forecast (Open-Meteo)")
    expect(rows[0]).toHaveTextContent("Server: –")
    expect(rows[0]).toHaveTextContent("Problem: Unexpected answer: status 503")
    expect(within(rows[1]!).getByRole("rowheader")).toHaveTextContent(
      "Sun 29 Nov 2026 at 20:20",
    )
    expect(rows[1]).toHaveTextContent("Service: Map data")
    expect(rows[1]).toHaveTextContent("Server: Main")
    expect(rows[1]).toHaveTextContent("Problem: No answer in time")
    expect(
      section("Recent errors").queryByText(/Showing the/),
    ).not.toBeInTheDocument()
  })

  it("says how many errors there are when only the newest 50 are shown", async () => {
    render({
      [errorsRoute]: () =>
        jsonResponse(
          200,
          errorList(
            Array.from({ length: 50 }, () => forecastError),
            73,
          ),
        ),
    })

    expect(
      await screen.findByText(
        "Showing the 50 most recent of 73 errors from the last 30 days.",
      ),
    ).toBeInTheDocument()
  })

  it("says so when there is no error", async () => {
    render()

    expect(
      await screen.findByText("No service errors in the last 30 days."),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("table", { name: "Recent service errors" }),
    ).not.toBeInTheDocument()
  })

  it("shows the error with Retry, which loads the list again", async () => {
    let fail = true
    render({
      [errorsRoute]: () =>
        fail
          ? jsonResponse(500, {})
          : jsonResponse(200, errorList([forecastError])),
    })
    const user = userEvent.setup()

    const recent = await screen.findByRole("region", { name: "Recent errors" })
    const alert = await within(recent).findByRole("alert")
    expect(alert).toHaveTextContent("Error: Recent errors could not be read.")
    fail = false
    await user.click(within(alert).getByRole("button", { name: "Retry" }))

    expect(
      await screen.findByRole("table", { name: "Recent service errors" }),
    ).toBeInTheDocument()
    expect(section("Recent errors").queryByRole("alert")).toBeNull()
  })
})

const checkedAt = "2026-11-30T12:05:00Z"

function check(
  service: ServiceCheck["service"],
  responseTimeMs: number | null,
  timeoutSeconds: number,
  failure: ServiceFailure | null = null,
): ServiceCheck {
  return {
    service,
    available: failure === null,
    responseTimeMs,
    timeoutSeconds,
    failure,
  }
}

function report(services: ServiceCheck[]): ServiceStatus {
  return { checkedAt, services }
}

const allAvailable = report([
  check("forecast", 412, 4),
  check("locationSearch", 830, 5),
  check("mapDataMain", 1830, 6),
])

// Feature 015 spec User Story 1, FR-002 to FR-006, FR-008.
describe("ServiceStatusPage: Services", () => {
  it("announces the checking text", async () => {
    render()

    const services = await screen.findByRole("region", { name: "Services" })
    expect(within(services).getByRole("status")).toHaveTextContent(
      "Checking services…",
    )
  })

  it("shows each service in order, in words, with its response time and the check time", async () => {
    render({
      [statusRoute]: () =>
        jsonResponse(
          200,
          report([
            check("forecast", 412, 4),
            check("locationSearch", 830, 5),
            check("mapDataMain", null, 6, {
              kind: "timeout",
              statusCode: null,
            }),
          ]),
        ),
    })

    const table = await screen.findByRole("table", {
      name: "External services",
    })
    const rows = within(table).getAllByRole("row").slice(1)
    expect(rows).toHaveLength(3)
    expect(within(rows[0]!).getByRole("rowheader")).toHaveTextContent(
      "Weather forecast (Open-Meteo)",
    )
    expect(rows[0]).toHaveTextContent("Status: ✓ Available")
    expect(rows[0]).toHaveTextContent("Response time: 0.4 s")
    expect(rows[0]).toHaveTextContent("Problem: –")
    expect(within(rows[1]!).getByRole("rowheader")).toHaveTextContent(
      "Location search (Open-Meteo)",
    )
    expect(rows[1]).toHaveTextContent("Response time: 0.8 s")
    expect(within(rows[2]!).getByRole("rowheader")).toHaveTextContent(
      "Map data (main server)",
    )
    expect(rows[2]).toHaveTextContent("Status: ✗ Unavailable")
    expect(rows[2]).toHaveTextContent("Response time: –")
    expect(rows[2]).toHaveTextContent("Problem: No answer within 6 seconds")
    const services = section("Services")
    expect(services.getByText("Checked at 14:05")).toBeInTheDocument()
    expect(services.getByRole("status")).toHaveTextContent(
      "Services checked at 14:05.",
    )
  })

  it("shows the fallback server as a fourth row and each reason in words", async () => {
    render({
      [statusRoute]: () =>
        jsonResponse(
          200,
          report([
            check("forecast", 300, 4, { kind: "network", statusCode: null }),
            check("locationSearch", 200, 5, {
              kind: "unexpectedStatus",
              statusCode: 503,
            }),
            check("mapDataMain", 900, 6, {
              kind: "invalidResponse",
              statusCode: null,
            }),
            check("mapDataFallback", 1200, 6),
          ]),
        ),
    })

    const table = await screen.findByRole("table", {
      name: "External services",
    })
    const rows = within(table).getAllByRole("row").slice(1)
    expect(rows).toHaveLength(4)
    expect(rows[0]).toHaveTextContent("Problem: No connection")
    expect(rows[1]).toHaveTextContent("Problem: Unexpected answer: status 503")
    expect(rows[2]).toHaveTextContent("Problem: The answer could not be read")
    expect(within(rows[3]!).getByRole("rowheader")).toHaveTextContent(
      "Map data (fallback server)",
    )
    expect(rows[3]).toHaveTextContent("Status: ✓ Available")
    expect(rows[3]).toHaveTextContent("Response time: 1.2 s")
  })

  it("marks Check again unavailable while checking, keeps the last result and keeps focus on the button", async () => {
    let answer: (response: Response) => void = () => {}
    let calls = 0
    const { requests } = render({
      [statusRoute]: () => {
        calls += 1
        if (calls === 1) {
          return jsonResponse(200, allAvailable)
        }
        return new Promise<Response>((resolve) => {
          answer = resolve
        })
      },
    })
    const user = userEvent.setup()

    await screen.findByRole("table", { name: "External services" })
    const button = section("Services").getByRole("button", {
      name: "Check again",
    })
    expect(button).toHaveAttribute("aria-disabled", "false")
    await user.click(button)

    expect(button).toHaveAttribute("aria-disabled", "true")
    expect(button).toHaveFocus()
    expect(section("Services").getByRole("status")).toHaveTextContent(
      "Checking services…",
    )
    expect(
      screen.getByRole("table", { name: "External services" }),
    ).toBeInTheDocument()
    await user.click(button)
    expect(
      requests.filter(
        (request) => request.path === "/api/admin/service-status",
      ),
    ).toHaveLength(2)

    answer(jsonResponse(200, allAvailable))

    await waitFor(() =>
      expect(button).toHaveAttribute("aria-disabled", "false"),
    )
    expect(button).toHaveFocus()
  })

  it("shows the error with Retry, which checks again", async () => {
    let fail = true
    render({
      [statusRoute]: () =>
        fail ? jsonResponse(500, {}) : jsonResponse(200, allAvailable),
    })
    const user = userEvent.setup()

    const services = await screen.findByRole("region", { name: "Services" })
    const alert = await within(services).findByRole("alert")
    expect(alert).toHaveTextContent("Error: Service status could not be read.")
    fail = false
    await user.click(within(alert).getByRole("button", { name: "Retry" }))

    expect(
      await screen.findByRole("table", { name: "External services" }),
    ).toBeInTheDocument()
    expect(section("Services").queryByRole("alert")).toBeNull()
  })

  it("keeps Recent errors when the check fails", async () => {
    render({
      [statusRoute]: () => jsonResponse(500, {}),
      [errorsRoute]: () => jsonResponse(200, errorList([forecastError])),
    })

    const services = await screen.findByRole("region", { name: "Services" })
    expect(await within(services).findByRole("alert")).toBeInTheDocument()
    expect(
      await screen.findByRole("table", { name: "Recent service errors" }),
    ).toBeInTheDocument()
  })

  it("keeps Services when the error list fails", async () => {
    render({
      [statusRoute]: () => jsonResponse(200, allAvailable),
      [errorsRoute]: () => jsonResponse(500, {}),
    })

    expect(
      await within(
        await screen.findByRole("region", { name: "Recent errors" }),
      ).findByRole("alert"),
    ).toBeInTheDocument()
    expect(
      await screen.findByRole("table", { name: "External services" }),
    ).toBeInTheDocument()
    expect(section("Services").queryByRole("alert")).toBeNull()
  })
})

function serviceStatusRequests(requests: RecordedRequest[]) {
  return requests.filter(
    (request) =>
      request.path === statusRoute.slice(4) ||
      request.path === errorsRoute.slice(4),
  )
}

// Feature 015 spec User Story 3, FR-013, FR-014: the same guards as the other admin pages.
describe("ServiceStatusPage: access", () => {
  it("sends a visitor to log in, then opens the page after an administrator logs in", async () => {
    const administrator = signedInUser("Administrator")
    let signedIn = false
    const { requests } = routeFetch({
      "GET /api/auth/me": () =>
        signedIn ? jsonResponse(200, administrator) : jsonResponse(401),
      "POST /api/auth/login": () => {
        signedIn = true
        return jsonResponse(200, administrator)
      },
      [statusRoute]: () => jsonResponse(200, allAvailable),
      [errorsRoute]: () => jsonResponse(200, errorList([])),
    })
    const { currentLocation } = renderAppWithLocation("/admin/status")

    expect(await screen.findByText("Log in to continue.")).toBeInTheDocument()
    expect(currentLocation()).toBe("/login?returnTo=%2Fadmin%2Fstatus")
    expect(serviceStatusRequests(requests)).toHaveLength(0)

    const user = userEvent.setup()
    await user.type(screen.getByLabelText("Email"), administrator.email)
    await user.type(screen.getByLabelText("Password"), "Password123!")
    await user.click(screen.getByRole("button", { name: "Log in" }))

    expect(
      await screen.findByRole("heading", { level: 1, name: "Service status" }),
    ).toBeInTheDocument()
    expect(currentLocation()).toBe("/admin/status")
  })

  it("shows Access denied to an Active Registered User without asking the server", async () => {
    const { requests, currentLocation } = render({}, () =>
      signedInUser("Registered User"),
    )

    expect(
      await screen.findByRole("heading", { level: 1, name: "Access denied" }),
    ).toBeInTheDocument()
    expect(currentLocation()).toBe("/admin/status")
    expect(
      screen.queryByRole("heading", { name: "Service status" }),
    ).not.toBeInTheDocument()
    expect(serviceStatusRequests(requests)).toHaveLength(0)
  })

  it.each([
    ["Registered User", "Suspended"],
    ["Administrator", "Suspended"],
  ] as const)(
    "sends a %s with status %s to the Account suspended page",
    async (role, status) => {
      const { requests, currentLocation } = render({}, () =>
        signedInUser(role, status),
      )

      expect(
        await screen.findByRole("heading", {
          level: 1,
          name: "Account suspended",
        }),
      ).toBeInTheDocument()
      expect(currentLocation()).toBe("/account-suspended")
      expect(serviceStatusRequests(requests)).toHaveLength(0)
    },
  )
})
