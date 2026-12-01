import { create } from "zustand"
import { ApiError } from "../api/apiClient"
import { getServiceStatus } from "../api/serviceStatusApi"
import { formatErrorMessage } from "../helpers/formatErrorMessage"
import { serviceCheckTimeoutMs, startTimeout } from "../helpers/timedRequest"
import type { ServiceStatus } from "../types/serviceStatus"
import { useCurrentUserStore } from "./useCurrentUserStore"

export const checkingMessage = "Checking services…"
export const statusReadFailedMessage = formatErrorMessage(
  "Service status could not be read.",
)

// The Services section of the Service status page (feature 015 spec FR-003 to FR-006): a live check of every external
// service. One check at a time: Check again does nothing while a check runs. The last result stays shown while a new
// one runs but is dropped when that check fails, and a check without an answer after 15 seconds counts as a failure.
export interface ServiceStatusState {
  status: "idle" | "checking" | "loaded" | "error"
  report: ServiceStatus | null
  controller: AbortController | null
  check: () => Promise<void>
  reset: () => void
}

export const initialServiceStatusState: Pick<
  ServiceStatusState,
  "status" | "report" | "controller"
> = {
  status: "idle",
  report: null,
  controller: null,
}

export const useServiceStatusStore = create<ServiceStatusState>()(
  (set, get) => ({
    ...initialServiceStatusState,
    check: async () => {
      if (get().status === "checking") {
        return
      }

      const abort = new AbortController()
      set({ status: "checking", controller: abort })
      const clearTimer = startTimeout(abort, serviceCheckTimeoutMs)
      let report: ServiceStatus | null = null
      let refused = false
      try {
        report = await getServiceStatus(abort.signal)
      } catch (error) {
        // A 5xx, a network error or the timeout. Technical details are never shown.
        refused =
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
      } finally {
        clearTimer()
      }

      // reset() has taken over, so this answer is dropped.
      if (get().controller !== abort) {
        return
      }

      if (report) {
        set({ status: "loaded", report, controller: null })
        return
      }

      if (refused) {
        // The session ended or the account changed: the guards send the user on after the refresh.
        void useCurrentUserStore.getState().refresh()
      }

      // The previous result is no longer current, so it is not shown beside the error (feature 015 code review).
      set({ status: "error", report: null, controller: null })
    },
    reset: () => {
      get().controller?.abort()
      set(initialServiceStatusState)
    },
  }),
)
