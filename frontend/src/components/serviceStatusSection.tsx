import { formatCheckedAt } from "../helpers/formatSavedAt"
import {
  checkFailureText,
  checkedServiceName,
  responseTimeText,
} from "../helpers/serviceText"
import {
  checkingMessage,
  statusReadFailedMessage,
  useServiceStatusStore,
} from "../stores/useServiceStatusStore"

const headingId = "services-heading"

// The Services section of the Service status page (feature 015 spec FR-002 to FR-006): each external service checked
// just now, as "✓ Available" with its response time or "✗ Unavailable" with the reason, never by colour alone. On wide
// screens a table; on phones each service is a card with its values labelled (styles.css). Check again is marked
// unavailable while a check runs instead of being disabled, so it keeps keyboard focus (spec User Story 5).
export function ServiceStatusSection() {
  const status = useServiceStatusStore((state) => state.status)
  const report = useServiceStatusStore((state) => state.report)
  const checking = status === "checking"

  function checkAgain() {
    void useServiceStatusStore.getState().check()
  }

  return (
    <section aria-labelledby={headingId} className="service-section">
      <h2 id={headingId}>Services</h2>
      <p role="status">
        {checking
          ? checkingMessage
          : status === "loaded" && report
            ? `Services checked at ${formatCheckedAt(report.checkedAt)}.`
            : ""}
      </p>
      {status === "error" && (
        <div role="alert" className="server-error">
          <p>{statusReadFailedMessage}</p>
          <button type="button" onClick={checkAgain}>
            Retry
          </button>
        </div>
      )}
      {report && (
        <>
          <table className="saved-plans service-list">
            <caption className="visually-hidden">External services</caption>
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Status</th>
                <th scope="col">Response time</th>
                <th scope="col">Problem</th>
              </tr>
            </thead>
            <tbody>
              {report.services.map((check) => (
                <tr key={check.service}>
                  <th scope="row">{checkedServiceName(check.service)}</th>
                  <td>
                    <span className="cell-label">Status: </span>
                    {check.available ? "✓ Available" : "✗ Unavailable"}
                  </td>
                  <td>
                    <span className="cell-label">Response time: </span>
                    {check.responseTimeMs === null
                      ? "–"
                      : responseTimeText(check.responseTimeMs)}
                  </td>
                  <td>
                    <span className="cell-label">Problem: </span>
                    {check.failure
                      ? checkFailureText(check.failure, check.timeoutSeconds)
                      : "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>Checked at {formatCheckedAt(report.checkedAt)}</p>
        </>
      )}
      {status !== "error" && (
        <p className="service-actions">
          <button
            type="button"
            aria-disabled={checking}
            onClick={checking ? undefined : checkAgain}
          >
            Check again
          </button>
        </p>
      )}
    </section>
  )
}
