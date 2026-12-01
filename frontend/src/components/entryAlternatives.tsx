import { alternativeTimeText } from "../helpers/alternativeText"
import { scheduleWeatherText } from "../helpers/scheduleText"
import type { PlanAlternative } from "../types/planCheck"

export const noAlternativeMessage =
  "No alternative found for this activity. Keep it or remove it."

// The alternatives of one scheduled activity with problems, below its "✗ Problem" reasons (feature 013 spec FR-002,
// FR-006, FR-007, FR-019, FR-020): a group named after the activity. On wide screens a table with the date and
// time, the weather and the actions; on phones each alternative is a card with labelled values (styles.css).
export function EntryAlternatives({
  activityName,
  alternatives,
}: {
  activityName: string
  alternatives: PlanAlternative[]
}) {
  const label = `Alternatives for ${activityName}`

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
                <td />
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
