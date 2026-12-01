import { acceptName, alternativeTimeText } from "../helpers/alternativeText"
import { scheduleWeatherText } from "../helpers/scheduleText"
import { usePlanAlternativesStore } from "../stores/usePlanAlternativesStore"
import type { PlanAlternative } from "../types/planCheck"

export const noAlternativeMessage =
  "No alternative found for this activity. Keep it or remove it."

// The alternatives of one scheduled activity with problems, below its "✗ Problem" reasons (feature 013 spec FR-002,
// FR-006 to FR-008, FR-019, FR-020): a group named after the activity. On wide screens a table with the date and
// time, the weather and the actions; on phones each alternative is a card with labelled values (styles.css).
// While a change is being applied the buttons are marked unavailable but keep their focus (spec FR-015).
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
  const label = `Alternatives for ${activityName}`

  function accept(alternative: PlanAlternative) {
    void usePlanAlternativesStore.getState().move(entryIndex, alternative)
  }

  return (
    <div role="group" aria-label={label} className="entry-alternatives">
      <p className="alternatives-heading">Alternatives</p>
      {alternatives.length === 0 ? (
        <p>{noAlternativeMessage}</p>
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
            {alternatives.map((alternative) => (
              <tr key={`${alternative.date}-${alternative.startTime}`}>
                <th scope="row">{alternativeTimeText(alternative)}</th>
                <td>
                  <span className="cell-label">Weather: </span>
                  {scheduleWeatherText(alternative.weather)}
                </td>
                <td>
                  <button
                    type="button"
                    aria-label={acceptName(activityName, alternative)}
                    aria-disabled={applying}
                    onClick={applying ? undefined : () => accept(alternative)}
                  >
                    Accept
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
