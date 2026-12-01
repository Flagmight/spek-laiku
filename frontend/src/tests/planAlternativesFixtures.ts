import type { PlanAlternative, PlanCheck } from "../types/planCheck"
import type { SavedPlan } from "../types/savedPlan"
import type { RecordedRequest } from "./renderApp"
import { jsonResponse, signedInUser } from "./renderApp"
import { planCheckWith, problem, weekendPlan } from "./savedPlansFixtures"

// Alternatives on the plan page (feature 013): weekendPlan, whose first entry (Cycling, Sat 21 Nov 10:00–13:00) is
// too windy, and two alternatives for it.

export const alternativesPlan = weekendPlan
export const checkRoute = `GET /api/plans/${alternativesPlan.id}/check`
export const moveRoute = `POST /api/plans/${alternativesPlan.id}/schedule/0/move`
export const removeRoute = `POST /api/plans/${alternativesPlan.id}/schedule/0/remove`

export const wind = problem("wind", { time: "11:00", value: 9, limit: 8 })

export const morning: PlanAlternative = {
  date: "2026-11-21",
  startTime: "07:00",
  endTime: "09:30",
  weather: { temperatureC: 5, rainMmPerHour: 0, windMs: 4.1, isIndoor: false },
}

export const sunday: PlanAlternative = {
  date: "2026-11-22",
  startTime: "10:00",
  endTime: "12:30",
  weather: { temperatureC: 7, rainMmPerHour: 0.2, windMs: 3, isIndoor: false },
}

// The check of weekendPlan where Cycling (the first entry) is too windy, with the given alternatives.
export function windyCycling(alternatives: PlanAlternative[]): PlanCheck {
  return planCheckWith([{ problems: [wind], alternatives }], alternativesPlan)
}

// Cycling moved to the given alternative and saved now (feature 013 spec FR-008).
export function movedTo(alternative: PlanAlternative): SavedPlan {
  return {
    ...alternativesPlan,
    savedAt: "2026-11-20T09:00:00Z",
    scheduled: [
      {
        ...alternativesPlan.scheduled[0]!,
        date: alternative.date,
        startTime: alternative.startTime,
        endTime: alternative.endTime,
      },
      alternativesPlan.scheduled[1]!,
    ],
  }
}

// Cycling moved to 07:00.
export const movedPlan = movedTo(morning)

// Cycling removed from the schedule and saved now (feature 013 spec FR-013).
export const removedPlan = {
  ...alternativesPlan,
  savedAt: "2026-11-20T09:00:00Z",
  scheduled: [{ ...alternativesPlan.scheduled[1]!, travel: null }],
  unscheduled: [
    ...alternativesPlan.unscheduled,
    { activityName: "Cycling", reason: "removed" as const },
  ],
}

// The routes of the plan page with Cycling too windy and the given alternatives. Until a move or remove succeeds the
// check shows the problem; after it, the plan is the moved plan or removedPlan and fits. `move` answers the move
// request (by default 200 with Cycling moved to the requested date and start time).
export function alternativesRoutes(
  alternatives: PlanAlternative[],
  move: (request: RecordedRequest) => Response | Promise<Response> = (
    request,
  ) => jsonResponse(200, movedTo(requested(alternatives, request))),
) {
  let saved: SavedPlan = alternativesPlan
  return {
    "GET /api/auth/me": () => jsonResponse(200, signedInUser()),
    [`GET /api/plans/${alternativesPlan.id}`]: () => jsonResponse(200, saved),
    [checkRoute]: () =>
      jsonResponse(
        200,
        saved === alternativesPlan
          ? windyCycling(alternatives)
          : planCheckWith([], saved),
      ),
    [moveRoute]: async (request: RecordedRequest) => {
      const response = await move(request)
      if (response.status === 200) {
        saved = (await response.clone().json()) as SavedPlan
      }
      return response
    },
    [removeRoute]: () => {
      saved = removedPlan
      return jsonResponse(200, removedPlan)
    },
  }
}

// The alternative a move request asks for, by its date and start time.
function requested(
  alternatives: PlanAlternative[],
  request: RecordedRequest,
): PlanAlternative {
  const { date, startTime } = request.body as {
    date: string
    startTime: string
  }
  const alternative = alternatives.find(
    (candidate) => candidate.date === date && candidate.startTime === startTime,
  )
  if (!alternative) {
    throw new Error(`No alternative at ${date} ${startTime}`)
  }
  return alternative
}
