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
