import { describe, expect, it, vi } from "vitest"
import { planRequestTimeoutMs } from "../helpers/timedRequest"
import { useCurrentUserStore } from "../stores/useCurrentUserStore"
import {
  errorsLoadFailedMessage,
  loadingErrorsMessage,
  useServiceErrorsStore,
} from "../stores/useServiceErrorsStore"
import type { ServiceErrorList } from "../types/serviceStatus"
import { jsonResponse, routeFetch } from "./renderApp"

const route = "GET /api/admin/service-errors"

const list: ServiceErrorList = {
  total: 73,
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

function store() {
  return useServiceErrorsStore.getState()
}

// The Recent errors section (feature 015 spec FR-008).
describe("useServiceErrorsStore", () => {
  it("names its loading and error texts", () => {
    expect(loadingErrorsMessage).toBe("Loading recent errors…")
    expect(errorsLoadFailedMessage).toBe(
      "Error: Recent errors could not be read.",
    )
  })

  it("is loading while the request runs, then loaded with the list and total", async () => {
    let answer: (response: Response) => void = () => {}
    routeFetch({
      [route]: () => new Promise<Response>((resolve) => (answer = resolve)),
    })

    const loading = store().load()
    expect(store().status).toBe("loading")
    answer(jsonResponse(200, list))
    await loading

    expect(store().status).toBe("loaded")
    expect(store().total).toBe(73)
    expect(store().errors).toEqual(list.errors)
  })

  it("shows the error state for a server error, and loads again on Retry", async () => {
    let fail = true
    routeFetch({
      [route]: () => (fail ? jsonResponse(500, {}) : jsonResponse(200, list)),
    })

    await store().load()
    expect(store().status).toBe("error")

    fail = false
    await store().load()
    expect(store().status).toBe("loaded")
  })

  it("counts a request without an answer after 10 seconds as an error", async () => {
    vi.useFakeTimers()
    try {
      routeFetch({ [route]: () => new Promise<Response>(() => {}) })

      const loading = store().load()
      await vi.advanceTimersByTimeAsync(planRequestTimeoutMs)
      await loading

      expect(store().status).toBe("error")
    } finally {
      vi.useRealTimers()
    }
  })

  it.each([401, 403])(
    "refreshes the current user when the list answers %i",
    async (status) => {
      const refresh = vi
        .spyOn(useCurrentUserStore.getState(), "refresh")
        .mockResolvedValue()
      routeFetch({ [route]: () => jsonResponse(status, {}) })

      await store().load()

      expect(refresh).toHaveBeenCalledTimes(1)
      expect(store().status).toBe("error")
    },
  )

  it("drops an answer that arrives after reset", async () => {
    let answer: (response: Response) => void = () => {}
    routeFetch({
      [route]: () => new Promise<Response>((resolve) => (answer = resolve)),
    })

    const loading = store().load()
    store().reset()
    answer(jsonResponse(200, list))
    await loading

    expect(store().status).toBe("idle")
    expect(store().errors).toEqual([])
  })
})
