import { describe, expect, it } from "vitest"
import {
  alternativeKey,
  usePlanAlternativesStore,
} from "../stores/usePlanAlternativesStore"
import { usePlanCheckStore } from "../stores/usePlanCheckStore"
import { useSavedPlanStore } from "../stores/useSavedPlanStore"
import type { PlanAlternative } from "../types/planCheck"
import type { SavedPlan } from "../types/savedPlan"
import { jsonResponse, routeFetch, signedInUser } from "./renderApp"
import type { RecordedRequest } from "./renderApp"
import {
  planCheckWith,
  problem,
  savedPlanId,
  weekendPlan,
} from "./savedPlansFixtures"

const planRoute = `GET /api/plans/${savedPlanId}`
const checkRoute = `GET /api/plans/${savedPlanId}/check`
const moveRoute = `POST /api/plans/${savedPlanId}/schedule/0/move`

const morning: PlanAlternative = {
  date: "2026-11-21",
  startTime: "07:00",
  endTime: "09:30",
  weather: { temperatureC: 5, rainMmPerHour: 0, windMs: 4, isIndoor: false },
}

// Cycling moved to 07:00, saved now.
const movedPlan: SavedPlan = {
  ...weekendPlan,
  savedAt: "2026-11-20T09:00:00Z",
  scheduled: [
    { ...weekendPlan.scheduled[0]!, startTime: "07:00", endTime: "09:30" },
    weekendPlan.scheduled[1]!,
  ],
}

function store() {
  return usePlanAlternativesStore.getState()
}

// The plan page after a check that found Cycling too windy, with one alternative.
function checked() {
  useSavedPlanStore.setState({
    status: "loaded",
    plan: weekendPlan,
    planId: savedPlanId,
  })
  usePlanCheckStore.setState({
    status: "checked",
    planId: savedPlanId,
    result: planCheckWith(
      [
        {
          problems: [problem("wind", { time: "11:00", value: 9, limit: 8 })],
          alternatives: [morning],
        },
      ],
      weekendPlan,
    ),
  })
}

function routes(
  move: (request: RecordedRequest) => Response | Promise<Response>,
) {
  return routeFetch({
    "GET /api/auth/me": () => jsonResponse(200, signedInUser()),
    [planRoute]: () => jsonResponse(200, movedPlan),
    [checkRoute]: () => new Promise<Response>(() => {}),
    [moveRoute]: move,
  })
}

function sent(requests: RecordedRequest[], route: string) {
  return requests.filter(
    (request) => `${request.method} ${request.path}` === route,
  )
}

// Feature 013 data-model.md "usePlanAlternativesStore", spec FR-008 to FR-010, FR-014 to FR-017.
describe("usePlanAlternativesStore", () => {
  it("applies the move with the checked version, shows the saved plan and checks it again", async () => {
    checked()
    let release: (response: Response) => void = () => {}
    const { requests } = routes(
      () => new Promise<Response>((resolve) => (release = resolve)),
    )

    const moving = store().move(0, morning)
    expect(store().status).toBe("applying")
    release(jsonResponse(200, movedPlan))
    await moving

    expect(sent(requests, moveRoute)[0]!.body).toEqual({
      version: 1,
      date: "2026-11-21",
      startTime: "07:00",
    })
    expect(store().status).toBe("applied")
    expect(store().focusTarget).toEqual({
      date: "2026-11-21",
      startTime: "07:00",
    })
    expect(useSavedPlanStore.getState().plan).toEqual(movedPlan)
    expect(usePlanCheckStore.getState().status).toBe("checking")
    expect(sent(requests, checkRoute)).toHaveLength(1)
  })

  it("ignores a second change while one is being applied", async () => {
    checked()
    const { requests } = routes(() => new Promise<Response>(() => {}))

    void store().move(0, morning)
    await store().move(0, morning)

    expect(sent(requests, moveRoute)).toHaveLength(1)
  })

  it("sends nothing without a current check", async () => {
    const { requests } = routes(() => jsonResponse(200, movedPlan))

    await store().move(0, morning)

    expect(requests).toHaveLength(0)
    expect(store().status).toBe("idle")
  })

  it("loads the plan and checks it again when it changed since the check", async () => {
    checked()
    const { requests } = routes(() =>
      jsonResponse(409, { status: 409, code: "planChanged" }),
    )

    await store().move(0, morning)

    expect(store().status).toBe("planChanged")
    expect(sent(requests, planRoute)).toHaveLength(1)
    expect(sent(requests, checkRoute)).toHaveLength(1)
  })

  it("checks the plan again when the alternative no longer fits", async () => {
    checked()
    const { requests } = routes(() =>
      jsonResponse(409, { status: 409, code: "noLongerFits" }),
    )

    await store().move(0, morning)

    expect(store().status).toBe("noLongerFits")
    expect(sent(requests, planRoute)).toHaveLength(0)
    expect(sent(requests, checkRoute)).toHaveLength(1)
    expect(useSavedPlanStore.getState().plan).toEqual(weekendPlan)
  })

  it.each([
    [
      jsonResponse(503, { status: 503, service: "forecast" }),
      "weatherUnavailable",
    ],
    [jsonResponse(429, { status: 429 }), "tooManyRequests"],
    [jsonResponse(500, {}), "serverError"],
  ] as const)(
    "keeps the plan and lets Retry send the same change (%#: %s)",
    async (response, status) => {
      checked()
      let answers = 0
      const { requests } = routes(() =>
        ++answers === 1 ? response : jsonResponse(200, movedPlan),
      )

      await store().move(0, morning)
      expect(store().status).toBe(status)
      expect(useSavedPlanStore.getState().plan).toEqual(weekendPlan)

      await store().retry()

      const moves = sent(requests, moveRoute)
      expect(moves).toHaveLength(2)
      expect(moves[1]!.body).toEqual(moves[0]!.body)
      expect(store().status).toBe("applied")
    },
  )

  it.each([401, 403])("refreshes the signed-in user on %i", async (code) => {
    checked()
    const { requests } = routes(() =>
      jsonResponse(code, code === 401 ? undefined : { status: 403 }),
    )

    await store().move(0, morning)

    expect(store().status).toBe("idle")
    expect(sent(requests, "GET /api/auth/me")).toHaveLength(1)
  })

  it("forgets rejected alternatives when the plan is checked again", () => {
    checked()
    routes(() => jsonResponse(200, movedPlan))
    usePlanAlternativesStore.setState({
      rejected: [alternativeKey(0, morning)],
    })

    void usePlanCheckStore.getState().check(savedPlanId)

    expect(store().rejected).toEqual([])
  })

  it("removes the entry with the checked version and moves focus to the unscheduled activities", async () => {
    checked()
    const removeRoute = `POST /api/plans/${savedPlanId}/schedule/0/remove`
    const { requests } = routeFetch({
      "GET /api/auth/me": () => jsonResponse(200, signedInUser()),
      [checkRoute]: () => new Promise<Response>(() => {}),
      [removeRoute]: () => jsonResponse(200, movedPlan),
    })

    await store().remove(0)

    expect(sent(requests, removeRoute)[0]!.body).toEqual({ version: 1 })
    expect(store().status).toBe("applied")
    expect(store().focusTarget).toBe("unscheduled")
    expect(sent(requests, checkRoute)).toHaveLength(1)
  })

  it("keeps the plan when a remove fails, and Retry removes it", async () => {
    checked()
    const removeRoute = `POST /api/plans/${savedPlanId}/schedule/0/remove`
    let answers = 0
    const { requests } = routeFetch({
      "GET /api/auth/me": () => jsonResponse(200, signedInUser()),
      [checkRoute]: () => new Promise<Response>(() => {}),
      [removeRoute]: () =>
        ++answers === 1 ? jsonResponse(500, {}) : jsonResponse(200, movedPlan),
    })

    await store().remove(0)
    expect(store().status).toBe("serverError")
    expect(useSavedPlanStore.getState().plan).toEqual(weekendPlan)

    await store().retry()

    expect(sent(requests, removeRoute)).toHaveLength(2)
    expect(store().status).toBe("applied")
  })

  it("records each rejected alternative", () => {
    store().reject(alternativeKey(0, morning))

    expect(store().rejected).toEqual(["0-2026-11-21-07:00"])
  })
})
