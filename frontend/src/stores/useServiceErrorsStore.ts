import { create } from "zustand"
import { ApiError } from "../api/apiClient"
import { getServiceErrors } from "../api/serviceStatusApi"
import { formatErrorMessage } from "../helpers/formatErrorMessage"
import { startTimeout } from "../helpers/timedRequest"
import type {
  ServiceErrorEntry,
  ServiceErrorList,
} from "../types/serviceStatus"
import { useCurrentUserStore } from "./useCurrentUserStore"

export const loadingErrorsMessage = "Loading recent errors…"
export const errorsLoadFailedMessage = formatErrorMessage(
  "Recent errors could not be read.",
)

// The Recent errors section of the Service status page (feature 015 spec FR-008). It loads and fails on its own, apart
// from the check of the services. Each load aborts the one before it.
export interface ServiceErrorsState {
  status: "idle" | "loading" | "loaded" | "error"
  total: number
  errors: ServiceErrorEntry[]
  controller: AbortController | null
  load: () => Promise<void>
  reset: () => void
}

export const initialServiceErrorsState: Pick<
  ServiceErrorsState,
  "status" | "total" | "errors" | "controller"
> = {
  status: "idle",
  total: 0,
  errors: [],
  controller: null,
}

export const useServiceErrorsStore = create<ServiceErrorsState>()(
  (set, get) => ({
    ...initialServiceErrorsState,
    load: async () => {
      get().controller?.abort()
      const abort = new AbortController()
      set({ status: "loading", controller: abort })
      const clearTimer = startTimeout(abort)
      let list: ServiceErrorList | null = null
      let refused = false
      try {
        list = await getServiceErrors(abort.signal)
      } catch (error) {
        // A 5xx, a network error or the timeout. Technical details are never shown.
        refused =
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
      } finally {
        clearTimer()
      }

      // A later load or reset() has taken over, so this answer is dropped.
      if (get().controller !== abort) {
        return
      }

      if (list) {
        set({
          status: "loaded",
          total: list.total,
          errors: list.errors,
          controller: null,
        })
        return
      }

      if (refused) {
        // The session ended or the account changed: the guards send the user on after the refresh.
        void useCurrentUserStore.getState().refresh()
      }

      set({ status: "error", controller: null })
    },
    reset: () => {
      get().controller?.abort()
      set(initialServiceErrorsState)
    },
  }),
)
