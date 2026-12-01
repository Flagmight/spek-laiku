import type { PlanAlternative } from "../types/planCheck"
import type { SavedPlan } from "../types/savedPlan"
import { ApiError, apiFetch } from "./apiClient"
import { failedService } from "./planStepAnswer"

export type PlanScheduleChangeAnswer =
  | { kind: "changed"; plan: SavedPlan }
  | { kind: "planChanged" }
  | { kind: "noLongerFits" }
  | { kind: "started" }
  | { kind: "weatherUnavailable" }
  | { kind: "tooManyRequests" }
  | { kind: "notFound" }
  | { kind: "unauthorized" }
  | { kind: "forbidden" }

export interface MovePlanEntryRequest {
  version: number
  date: string
  startTime: string
}

// Moves one scheduled entry of a saved plan to an alternative's date and start, and saves the plan (feature 013
// contracts/plan-alternatives-api.md). The server checks the slot again; the answer is the plan as saved now.
export function movePlanEntry(
  planId: string,
  entryIndex: number,
  request: MovePlanEntryRequest,
  signal?: AbortSignal,
): Promise<PlanScheduleChangeAnswer> {
  return postChange(planId, entryIndex, "move", request, signal)
}

// Takes one scheduled entry out of a saved plan's schedule, listed as removed (feature 013 spec FR-013). It needs no
// forecast.
export function removePlanEntry(
  planId: string,
  entryIndex: number,
  request: { version: number },
  signal?: AbortSignal,
): Promise<PlanScheduleChangeAnswer> {
  return postChange(planId, entryIndex, "remove", request, signal)
}

// One change to a saved plan's schedule: moving an entry to an alternative, or removing it. The version is the one
// the plan's check returned.
export type PlanScheduleChangeRequest =
  | {
      kind: "move"
      planId: string
      entryIndex: number
      version: number
      alternative: PlanAlternative
    }
  | { kind: "remove"; planId: string; entryIndex: number; version: number }

// Sends a move or a remove.
export function sendPlanScheduleChange(
  request: PlanScheduleChangeRequest,
  signal?: AbortSignal,
): Promise<PlanScheduleChangeAnswer> {
  return request.kind === "move"
    ? movePlanEntry(
        request.planId,
        request.entryIndex,
        {
          version: request.version,
          date: request.alternative.date,
          startTime: request.alternative.startTime,
        },
        signal,
      )
    : removePlanEntry(
        request.planId,
        request.entryIndex,
        { version: request.version },
        signal,
      )
}

// Sends one change and reads its answer. A 409 says why by its code; a 503 counts as the weather service only when
// the answer names it. Anything else, a 400 included, throws ApiError; network and abort errors pass through, so
// the caller treats them all as a server error.
async function postChange(
  planId: string,
  entryIndex: number,
  action: "move" | "remove",
  request: object,
  signal?: AbortSignal,
): Promise<PlanScheduleChangeAnswer> {
  const response = await apiFetch(
    `/api/plans/${encodeURIComponent(planId)}/schedule/${entryIndex}/${action}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
    },
  )

  switch (response.status) {
    case 200:
      return { kind: "changed", plan: (await response.json()) as SavedPlan }
    case 401:
      return { kind: "unauthorized" }
    case 403:
      return { kind: "forbidden" }
    case 404:
      return { kind: "notFound" }
    case 409: {
      const code = await conflictCode(response)
      if (
        code === "planChanged" ||
        code === "noLongerFits" ||
        code === "started"
      ) {
        return { kind: code }
      }
      break
    }
    case 429:
      return { kind: "tooManyRequests" }
    case 503:
      if ((await failedService(response)) === "forecast") {
        return { kind: "weatherUnavailable" }
      }
      break
  }

  throw new ApiError(response.status)
}

async function conflictCode(response: Response): Promise<unknown> {
  try {
    const problem = (await response.json()) as { code?: unknown }
    return problem.code
  } catch {
    return undefined
  }
}
