import { create } from "zustand"
import { movePlanEntry } from "../api/planScheduleChangesApi"
import type { PlanScheduleChangeAnswer } from "../api/planScheduleChangesApi"
import { startTimeout } from "../helpers/timedRequest"
import type { PlanAlternative } from "../types/planCheck"
import { useCurrentUserStore } from "./useCurrentUserStore"
import { usePlanCheckStore } from "./usePlanCheckStore"
import { useSavedPlanStore } from "./useSavedPlanStore"

export type PlanAlternativesStatus =
  | "idle"
  | "applying"
  | "applied"
  | "noLongerFits"
  | "planChanged"
  | "weatherUnavailable"
  | "tooManyRequests"
  | "serverError"

// Where focus goes once the changed plan is shown again: the moved entry (feature 013 spec FR-019).
export interface FocusTarget {
  date: string
  startTime: string
}

interface MoveRequest {
  planId: string
  entryIndex: number
  version: number
  alternative: PlanAlternative
}

// Changes to the open saved plan with its alternatives (feature 013 data-model.md "usePlanAlternativesStore"). One
// change at a time (spec FR-015). The plan's id and version come from the current check, so a change is always
// made to the version that was checked. After every change, and after a refusal that means the plan or the
// forecast moved on, the plan is checked again (spec FR-009, FR-010, FR-014). Never kept: the plan page resets it.
export interface PlanAlternativesState {
  status: PlanAlternativesStatus
  // The last change, for Retry after a service or server error.
  lastRequest: MoveRequest | null
  // The alternatives rejected since the last check, by alternativeKey (spec FR-011).
  rejected: string[]
  focusTarget: FocusTarget | null
  controller: AbortController | null
  // Does nothing while a change is being applied or without a current check.
  move: (entryIndex: number, alternative: PlanAlternative) => Promise<void>
  retry: () => Promise<void>
  clearFocusTarget: () => void
  reset: () => void
}

export const initialPlanAlternativesState: Pick<
  PlanAlternativesState,
  "status" | "lastRequest" | "rejected" | "focusTarget" | "controller"
> = {
  status: "idle",
  lastRequest: null,
  rejected: [],
  focusTarget: null,
  controller: null,
}

// One alternative of one entry, for the rejected list.
export function alternativeKey(
  entryIndex: number,
  alternative: PlanAlternative,
): string {
  return `${entryIndex}-${alternative.date}-${alternative.startTime}`
}

export const usePlanAlternativesStore = create<PlanAlternativesState>()((
  set,
  get,
) => {
  async function send(request: MoveRequest) {
    if (get().status === "applying") {
      return
    }

    const abort = new AbortController()
    set({ status: "applying", lastRequest: request, controller: abort })
    const clearTimer = startTimeout(abort)
    let answer: PlanScheduleChangeAnswer | null = null
    try {
      answer = await movePlanEntry(
        request.planId,
        request.entryIndex,
        {
          version: request.version,
          date: request.alternative.date,
          startTime: request.alternative.startTime,
        },
        abort.signal,
      )
    } catch {
      // A 400, a 5xx, a network error, the timeout or an abort: answer stays null, which is a server error.
    } finally {
      clearTimer()
    }

    // After reset() the answer belongs to nobody, so it is dropped.
    if (get().controller !== abort) {
      return
    }

    set({ controller: null })
    settle(request, answer)
  }

  function settle(
    request: MoveRequest,
    answer: PlanScheduleChangeAnswer | null,
  ) {
    const checkAgain = () =>
      void usePlanCheckStore.getState().check(request.planId)

    switch (answer?.kind) {
      case "changed":
        // The check starts first, so the page never shows the old check on the new plan.
        checkAgain()
        useSavedPlanStore.getState().replace(answer.plan)
        set({
          status: "applied",
          focusTarget: {
            date: request.alternative.date,
            startTime: request.alternative.startTime,
          },
        })
        return
      case "noLongerFits":
        set({ status: "noLongerFits" })
        checkAgain()
        return
      case "planChanged":
        set({ status: "planChanged" })
        void useSavedPlanStore.getState().load(request.planId)
        checkAgain()
        return
      case "weatherUnavailable":
      case "tooManyRequests":
        set({ status: answer.kind })
        return
      case "notFound":
        // The plan was deleted after it loaded: the page says it no longer exists.
        set({ status: "idle" })
        useSavedPlanStore.getState().markGone()
        return
      case "unauthorized":
      case "forbidden":
        // The account's state changed: the route guards show Log in, Access denied or Account Suspended.
        set({ status: "idle" })
        void useCurrentUserStore.getState().refresh()
        return
      default:
        set({ status: "serverError" })
    }
  }

  return {
    ...initialPlanAlternativesState,
    move: async (entryIndex, alternative) => {
      const { planId, result } = usePlanCheckStore.getState()
      if (!planId || !result) {
        return
      }

      await send({ planId, entryIndex, version: result.version, alternative })
    },
    retry: async () => {
      const { lastRequest } = get()
      if (lastRequest) {
        await send(lastRequest)
      }
    },
    clearFocusTarget: () => set({ focusTarget: null }),
    reset: () => {
      get().controller?.abort()
      set(initialPlanAlternativesState)
    },
  }
})

// Rejections hold only until the plan is checked again (spec FR-011).
usePlanCheckStore.subscribe((state, previous) => {
  if (state.status === "checking" && previous.status !== "checking") {
    usePlanAlternativesStore.setState({ rejected: [] })
  }
})
