import type { PlanAlternativesStatus } from "../stores/usePlanAlternativesStore"
import type { PlanAlternative } from "../types/planCheck"
import { formatPlanDateShort } from "./formatPlanDate"

// The words of an activity's alternatives on the plan page (feature 013 spec FR-006, FR-019). Display only.

// "Sat 21 Nov, 14:00–16:00", as the alternative's row shows it.
export function alternativeTimeText(alternative: PlanAlternative): string {
  return `${formatPlanDateShort(alternative.date)}, ${slotText(alternative)}`
}

// "Accept Kayaking, Sat 21 Nov 14:00–16:00": every button names its activity and, for an alternative, its time.
export function acceptName(
  activityName: string,
  alternative: PlanAlternative,
): string {
  return `Accept ${activityName}, ${buttonTimeText(alternative)}`
}

export function rejectName(
  activityName: string,
  alternative: PlanAlternative,
): string {
  return `Reject ${activityName}, ${buttonTimeText(alternative)}`
}

export function keepName(activityName: string): string {
  return `Keep ${activityName}`
}

export function removeName(activityName: string): string {
  return `Remove ${activityName} from schedule`
}

function buttonTimeText(alternative: PlanAlternative): string {
  return `${formatPlanDateShort(alternative.date)} ${slotText(alternative)}`
}

function slotText(alternative: PlanAlternative): string {
  return `${alternative.startTime}–${alternative.endTime}`
}

export const applyingText = "Applying changes…"
export const appliedText = "✓ Success: Changes applied."
export const noLongerFitsText =
  "This alternative no longer fits the forecast. Choose another."
export const startedText =
  "This activity has already started. It cannot be removed."
export const planChangedText =
  "This plan was changed since it was checked. It is checked again now."

// The status of the last change, which the "Plan check" region announces before its own message, so the region
// keeps one status line: "✓ Success: Changes applied." then "Checking your plan…" (feature 013 spec FR-014, FR-015).
export function changeStatusText(status: PlanAlternativesStatus): string {
  if (status === "applying") {
    return applyingText
  }

  return status === "applied" ? appliedText : ""
}
