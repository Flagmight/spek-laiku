import { describe, expect, it, vi } from "vitest"
import { serviceCheckTimeoutMs } from "../helpers/timedRequest"
import { useCurrentUserStore } from "../stores/useCurrentUserStore"
import {
  checkingMessage,
  statusReadFailedMessage,
  useServiceStatusStore,
} from "../stores/useServiceStatusStore"
import type { ServiceStatus } from "../types/serviceStatus"
import { jsonResponse, routeFetch } from "./renderApp"

const route = "GET /api/admin/service-status"

const report: ServiceStatus = {
  checkedAt: "2026-11-30T12:05:03Z",
  services: [
    {
      service: "forecast",
      available: true,
      responseTimeMs: 412,
      timeoutSeconds: 4,
      failure: null,
    },
  ],
}

function store() {
  return useServiceStatusStore.getState()
}

// The Services section (feature 015 spec FR-003 to FR-006).
describe("useServiceStatusStore", () => {
  it("names its checking and error texts", () => {
    expect(checkingMessage).toBe("Checking services…")
    expect(statusReadFailedMessage).toBe(
      "Error: Service status could not be read.",
    )
  })

  it("is checking while the request runs, then loaded with the report", async () => {
    let answer: (response: Response) => void = () => {}
    routeFetch({
      [route]: () => new Promise<Response>((resolve) => (answer = resolve)),
    })

    const checking = store().check()
    expect(store().status).toBe("checking")
    answer(jsonResponse(200, report))
    await checking

    expect(store().status).toBe("loaded")
    expect(store().report).toEqual(report)
  })

  it("ignores Check again while a check runs, and keeps the last report shown", async () => {
    let answer: (response: Response) => void = () => {}
    const { requests } = routeFetch({
      [route]: () => new Promise<Response>((resolve) => (answer = resolve)),
    })
    const first = store().check()
    answer(jsonResponse(200, report))
    await first

    const second = store().check()
    void store().check()

    expect(store().status).toBe("checking")
    expect(store().report).toEqual(report)
    expect(requests).toHaveLength(2)
    answer(jsonResponse(200, report))
    await second
  })

  it("shows the error state for a server error, and checks again on Retry", async () => {
    let fail = true
    routeFetch({
      [route]: () => (fail ? jsonResponse(500, {}) : jsonResponse(200, report)),
    })

    await store().check()
    expect(store().status).toBe("error")

    fail = false
    await store().check()
    expect(store().status).toBe("loaded")
  })

  it("drops the last report when Check again fails, so no old result is shown beside the error", async () => {
    let fail = false
    routeFetch({
      [route]: () => (fail ? jsonResponse(500, {}) : jsonResponse(200, report)),
    })
    await store().check()
    expect(store().report).toEqual(report)

    fail = true
    await store().check()

    expect(store().status).toBe("error")
    expect(store().report).toBeNull()
  })

  it("counts a check without an answer after 15 seconds as an error, not after 10", async () => {
    vi.useFakeTimers()
    try {
      routeFetch({ [route]: () => new Promise<Response>(() => {}) })

      const checking = store().check()
      await vi.advanceTimersByTimeAsync(10_000)
      expect(store().status).toBe("checking")
      await vi.advanceTimersByTimeAsync(serviceCheckTimeoutMs - 10_000)
      await checking

      expect(store().status).toBe("error")
    } finally {
      vi.useRealTimers()
    }
  })

  it.each([401, 403])(
    "refreshes the current user when the check answers %i",
    async (status) => {
      const refresh = vi
        .spyOn(useCurrentUserStore.getState(), "refresh")
        .mockResolvedValue()
      routeFetch({ [route]: () => jsonResponse(status, {}) })

      await store().check()

      expect(refresh).toHaveBeenCalledTimes(1)
      expect(store().status).toBe("error")
    },
  )
})
