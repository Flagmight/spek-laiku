import {
  noLongerFitsText,
  planChangedText,
  startedText,
} from "../helpers/alternativeText"
import { formatErrorMessage } from "../helpers/formatErrorMessage"
import { usePlanAlternativesStore } from "../stores/usePlanAlternativesStore"
import type { PlanAlternativesStatus } from "../stores/usePlanAlternativesStore"

// The refusals after which the plan is checked again (spec FR-009, FR-010, FR-013).
const refusalTexts: Partial<Record<PlanAlternativesStatus, string>> = {
  noLongerFits: noLongerFitsText,
  started: startedText,
  planChanged: planChangedText,
}

// The errors after which Retry sends the same change again (spec FR-016, FR-017).
const errorTexts: Partial<Record<PlanAlternativesStatus, string>> = {
  weatherUnavailable:
    "The forecast could not be updated. Your saved plan is unchanged.",
  tooManyRequests: "Too many requests. Wait a minute and try again.",
  serverError: "Changes could not be applied. Try again.",
}

// The refusals and errors of the last change to the plan with an alternative, in the "Plan check" region (feature
// 013 spec FR-009, FR-010, FR-016, FR-017), announced without moving focus. A refusal after which the plan is
// checked again is an alert without Retry; a service or server error has Retry, which sends the same change.
export function ChangeOutcome() {
  const status = usePlanAlternativesStore((state) => state.status)
  const error = errorTexts[status]
  const refusal = refusalTexts[status] ?? ""

  return (
    <>
      {refusal && <p role="alert">{refusal}</p>}
      {error && (
        <div className="server-error">
          <p role="alert">{formatErrorMessage(error)}</p>
          <button
            type="button"
            onClick={() => void usePlanAlternativesStore.getState().retry()}
          >
            Retry
          </button>
        </div>
      )}
    </>
  )
}
