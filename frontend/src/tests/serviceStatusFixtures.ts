import type { ServiceErrorList, ServiceStatus } from "../types/serviceStatus"
import type { RouteHandler } from "./renderApp"
import { jsonResponse, signedInUser } from "./renderApp"

// Service status answers shared by the accessibility, layout and keyboard tests (feature 015).

export const statusRoute = "GET /api/admin/service-status"
export const errorsRoute = "GET /api/admin/service-errors"

// Forecast and location search answer; the main map data server does not.
export const oneUnavailable: ServiceStatus = {
  checkedAt: "2026-11-30T12:05:00Z",
  services: [
    {
      service: "forecast",
      available: true,
      responseTimeMs: 412,
      timeoutSeconds: 4,
      failure: null,
    },
    {
      service: "locationSearch",
      available: true,
      responseTimeMs: 830,
      timeoutSeconds: 5,
      failure: null,
    },
    {
      service: "mapDataMain",
      available: false,
      responseTimeMs: null,
      timeoutSeconds: 6,
      failure: { kind: "timeout", statusCode: null },
    },
  ],
}

export const twoErrors: ServiceErrorList = {
  total: 2,
  errors: [
    {
      occurredAt: "2026-11-30T12:05:00Z",
      service: "forecast",
      server: null,
      kind: "unexpectedStatus",
      statusCode: 503,
    },
    {
      occurredAt: "2026-11-29T18:20:00Z",
      service: "mapData",
      server: "main",
      kind: "timeout",
      statusCode: null,
    },
  ],
}

// An Active Administrator on the Service status page; each answer can be replaced.
export function serviceStatusRoutes(
  overrides: Record<string, RouteHandler> = {},
): Record<string, RouteHandler> {
  return {
    "GET /api/auth/me": () => jsonResponse(200, signedInUser("Administrator")),
    [statusRoute]: () => jsonResponse(200, oneUnavailable),
    [errorsRoute]: () => jsonResponse(200, twoErrors),
    ...overrides,
  }
}
