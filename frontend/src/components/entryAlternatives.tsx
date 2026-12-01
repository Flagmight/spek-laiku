import { useEffect, useRef } from "react"
import {
  acceptName,
  alternativeTimeText,
  keepName,
  rejectName,
  removeName,
} from "../helpers/alternativeText"
import { scheduledEntryId } from "../helpers/planProblemText"
import { scheduleWeatherText } from "../helpers/scheduleText"
import {
  alternativeKey,
  usePlanAlternativesStore,
} from "../stores/usePlanAlternativesStore"
import type { PlanAlternative } from "../types/planCheck"

export const noAlternativeMessage =
  "No alternative found for this activity. Keep it or remove it."
export const noOtherAlternativeMessage =
  "No other alternative. Keep it or remove it."

// The alternatives of one scheduled activity with problems, below its "✗ Problem" reasons (feature 013 spec FR-002,
// FR-006 to FR-008, FR-011 to FR-013, FR-019, FR-020): a group named after the activity. On wide screens a table with
// the date and time, the weather and Accept and Reject; on phones each alternative is a card (styles.css). Without
// an alternative left, Keep changes nothing and Remove from schedule removes the activity. While a change is being
// applied the buttons are marked unavailable but keep their focus (spec FR-015).
export function EntryAlternatives({
  entryIndex,
  activityName,
  alternatives,
}: {
  entryIndex: number
  activityName: string
  alternatives: PlanAlternative[]
}) {
  const applying = usePlanAlternativesStore(
    (state) => state.status === "applying",
  )
  const rejected = usePlanAlternativesStore((state) => state.rejected)
  const group = useRef<HTMLDivElement>(null)
  // After Reject the row is gone: focus moves to the next Accept, or to the group (spec FR-019).
  const focusAfterReject = useRef<string | null>(null)
  const label = `Alternatives for ${activityName}`
  const shown = alternatives.filter(
    (alternative) =>
      !rejected.includes(alternativeKey(entryIndex, alternative)),
  )

  useEffect(() => {
    const name = focusAfterReject.current
    if (name === null) {
      return
    }

    focusAfterReject.current = null
    // Compared as text, not in a selector, so a name with a quote cannot break the page (code review).
    const next = Array.from(
      group.current?.querySelectorAll<HTMLElement>("button") ?? [],
    ).find((button) => button.getAttribute("aria-label") === name)
    ;(next ?? group.current)?.focus()
  })

  const store = () => usePlanAlternativesStore.getState()

  function reject(position: number) {
    const next = shown[position + 1] ?? shown[position - 1]
    focusAfterReject.current = next ? acceptName(activityName, next) : ""
    store().reject(alternativeKey(entryIndex, shown[position]!))
  }

  function keep() {
    document.getElementById(scheduledEntryId(entryIndex))?.focus()
  }

  function button(name: string, text: string, onClick: () => void) {
    return (
      <button
        type="button"
        aria-label={name}
        aria-disabled={applying}
        onClick={applying ? undefined : onClick}
      >
        {text}
      </button>
    )
  }

  return (
    <div
      role="group"
      aria-label={label}
      className="entry-alternatives"
      ref={group}
      tabIndex={-1}
    >
      <p className="alternatives-heading">Alternatives</p>
      {shown.length === 0 ? (
        <>
          <p>
            {alternatives.length === 0
              ? noAlternativeMessage
              : noOtherAlternativeMessage}
          </p>
          <p className="alternative-actions">
            {button(keepName(activityName), "Keep", keep)}{" "}
            {button(
              removeName(activityName),
              "Remove from schedule",
              () => void store().remove(entryIndex),
            )}
          </p>
        </>
      ) : (
        <table className="saved-plans alternative-list">
          <caption className="visually-hidden">{label}</caption>
          <thead>
            <tr>
              <th scope="col">Date and time</th>
              <th scope="col">Weather</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((alternative, position) => (
              <tr key={alternativeKey(entryIndex, alternative)}>
                <th scope="row">{alternativeTimeText(alternative)}</th>
                <td>
                  <span className="cell-label">Weather: </span>
                  {scheduleWeatherText(alternative.weather)}
                </td>
                <td>
                  <span className="alternative-actions">
                    {button(
                      acceptName(activityName, alternative),
                      "Accept",
                      () => void store().move(entryIndex, alternative),
                    )}{" "}
                    {button(
                      rejectName(activityName, alternative),
                      "Reject",
                      () => reject(position),
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
