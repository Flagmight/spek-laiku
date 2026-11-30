import { describe, expect, it } from "vitest"
import { ApiError } from "../api/apiClient"
import { getServiceErrors, getServiceStatus } from "../api/serviceStatusApi"
import type { ServiceErrorList, ServiceStatus } from "../types/serviceStatus"
import { jsonResponse, routeFetch } from "./renderApp"

const status: ServiceStatus = {
  checkedAt: "2026-11-30T12:05:03Z",
  services: [
    {
      service: "forecast",
      available: true,
      responseTimeMs: 412,
      timeoutSeconds: 4,
      failure: null,
    },
    {
      service: "mapDataMain",
      available: false,
      responseTimeMs: null,
      timeoutSeconds: 6,
      failure: { kind: "unexpectedStatus", statusCode: 502 },
    },
  ],
}

const errors: ServiceErrorList = {
  total: 1,
  errors: [
    {
      occurredAt: "2026-11-30T12:01:44Z",
      service: "mapData",
      server: "main",
      kind: "timeout",
      statusCode: null,
    },
  ],
}

describe("getServiceStatus", () => {
  it("returns the check on 200", async () => {
    routeFetch({
      "GET /api/admin/service-status": () => jsonResponse(200, status),
    })

    await expect(getServiceStatus()).resolves.toEqual(status)
  })

  it.each([401, 403, 500])("throws ApiError(%i) otherwise", async (code) => {
    routeFetch({
      "GET /api/admin/service-status": () => jsonResponse(code),
    })

    await expect(getServiceStatus()).rejects.toEqual(new ApiError(code))
  })
})

describe("getServiceErrors", () => {
  it("returns the list on 200", async () => {
    routeFetch({
      "GET /api/admin/service-errors": () => jsonResponse(200, errors),
    })

    await expect(getServiceErrors()).resolves.toEqual(errors)
  })

  it.each([401, 403, 500])("throws ApiError(%i) otherwise", async (code) => {
    routeFetch({
      "GET /api/admin/service-errors": () => jsonResponse(code),
    })

    await expect(getServiceErrors()).rejects.toEqual(new ApiError(code))
  })
})
