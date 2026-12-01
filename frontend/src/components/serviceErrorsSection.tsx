import { formatErrorTime } from "../helpers/formatSavedAt"
import {
  errorFailureText,
  errorServiceName,
  serverText,
} from "../helpers/serviceText"
import {
  errorsLoadFailedMessage,
  loadingErrorsMessage,
  useServiceErrorsStore,
} from "../stores/useServiceErrorsStore"

const headingId = "recent-errors-heading"

// The Recent errors section of the Service status page (feature 015 spec FR-008): the newest recorded service errors,
// newest first. On wide screens a table; on phones each error is a card titled with its time, each value labelled, as
// the User accounts list (styles.css). The status region is always rendered, so loading is announced without moving
// focus; a failure goes to an alert region with Retry.
export function ServiceErrorsSection() {
  const status = useServiceErrorsStore((state) => state.status)
  const total = useServiceErrorsStore((state) => state.total)
  const errors = useServiceErrorsStore((state) => state.errors)

  return (
    <section aria-labelledby={headingId} className="service-section">
      <h2 id={headingId}>Recent errors</h2>
      <p role="status">{status === "loading" ? loadingErrorsMessage : ""}</p>
      {status === "error" && (
        <div role="alert" className="server-error">
          <p>{errorsLoadFailedMessage}</p>
          <button
            type="button"
            onClick={() => void useServiceErrorsStore.getState().load()}
          >
            Retry
          </button>
        </div>
      )}
      {status === "loaded" && errors.length === 0 && (
        <p>No service errors in the last 30 days.</p>
      )}
      {status === "loaded" && total > errors.length && (
        <p>
          Showing the {errors.length} most recent of {total} errors from the
          last 30 days.
        </p>
      )}
      {status === "loaded" && errors.length > 0 && (
        <table className="saved-plans service-list">
          <caption className="visually-hidden">Recent service errors</caption>
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Service</th>
              <th scope="col">Server</th>
              <th scope="col">Problem</th>
            </tr>
          </thead>
          <tbody>
            {errors.map((error, index) => (
              // The answer has no id; the list is never reordered on the page, so the position keys it.
              <tr key={index}>
                <th scope="row">{formatErrorTime(error.occurredAt)}</th>
                <td>
                  <span className="cell-label">Service: </span>
                  {errorServiceName(error.service)}
                </td>
                <td>
                  <span className="cell-label">Server: </span>
                  {error.server ? serverText(error.server) : "–"}
                </td>
                <td>
                  <span className="cell-label">Problem: </span>
                  {errorFailureText(error.kind, error.statusCode)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
