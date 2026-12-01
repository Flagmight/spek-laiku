import { describe, expect, it } from "vitest"
import { ApiError } from "../api/apiClient"
import { movePlanEntry } from "../api/planScheduleChangesApi"
import { jsonResponse, routeFetch } from "./renderApp"
import { savedPlanId, weekendPlan } from "./savedPlansFixtures"

const moveRoute = `POST /api/plans/${savedPlanId}/schedule/1/move`
const request = { version: 48213, date: "2026-11-22", startTime: "10:00" }

function conflict(code: string) {
  return jsonResponse(409, { status: 409, title: "Conflict.", code })
}

// Feature 013 contracts/plan-alternatives-api.md.
describe("movePlanEntry", () => {
  it("posts the version, date and start to the entry's move address and returns the plan on 200", async () => {
    const { requests } = routeFetch({
      [moveRoute]: () => jsonResponse(200, weekendPlan),
    })

    expect(await movePlanEntry(savedPlanId, 1, request)).toEqual({
      kind: "changed",
      plan: weekendPlan,
    })
    expect(requests).toHaveLength(1)
    expect(requests[0].body).toEqual(request)
  })

  it.each([
    [conflict("planChanged"), "planChanged"],
    [conflict("noLongerFits"), "noLongerFits"],
    [
      jsonResponse(503, { status: 503, service: "forecast" }),
      "weatherUnavailable",
    ],
    [jsonResponse(429, { status: 429 }), "tooManyRequests"],
    [jsonResponse(404, { status: 404 }), "notFound"],
    [jsonResponse(401), "unauthorized"],
    [jsonResponse(403, { status: 403 }), "forbidden"],
  ])("reads the answer %# as %s", async (response, kind) => {
    routeFetch({ [moveRoute]: () => response })

    expect(await movePlanEntry(savedPlanId, 1, request)).toEqual({ kind })
  })

  it.each([
    [conflict("somethingElse"), 409],
    [jsonResponse(503, { status: 503, service: "places" }), 503],
    [
      jsonResponse(400, {
        errors: { startTime: ["Enter the start time as HH:mm."] },
      }),
      400,
    ],
    [jsonResponse(500, {}), 500],
  ])("throws ApiError for any other answer (%#)", async (response, status) => {
    routeFetch({ [moveRoute]: () => response })

    await expect(movePlanEntry(savedPlanId, 1, request)).rejects.toEqual(
      new ApiError(status),
    )
  })
})
