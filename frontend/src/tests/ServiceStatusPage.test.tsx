import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import type { CurrentUser } from "../types/currentUser"
import type {
  ServiceErrorEntry,
  ServiceErrorList,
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
