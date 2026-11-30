# API Contract: Service Status and Error Log (015)

Both endpoints are on `AdminServiceStatusController` under `[Authorize(Policy = AuthorizationPolicies.ActiveAdministrator)]`. Enum values are camelCase strings. Times are ISO 8601 UTC instants (`"2026-11-30T12:05:00Z"`); the page shows them in Lithuanian time.

## Authorization (both endpoints)

| Caller | Answer | Effect |
| --- | --- | --- |
| Visitor (no session) | `401`, empty body | No check runs, nothing read |
| Active Registered User | `403` | No check runs, nothing read |
| Suspended Registered User or Suspended Administrator | `403` | No check runs, nothing read (the page sends them to Account Suspended, as for every admin page) |
| Active Administrator | `200` | As below |

A technical failure answers `500` with the general problem details of `ApiExceptionHandler`, which hold no details.

## `GET /api/admin/service-status`

Runs a live check of every service, or waits for the check already running (spec FR-003, FR-007). It ends within 12 seconds. The request has no body or query.

**200**:

```json
{
  "checkedAt": "2026-11-30T12:05:03Z",
  "services": [
    { "service": "forecast",        "available": true,  "responseTimeMs": 412,  "timeoutSeconds": 4, "failure": null },
    { "service": "locationSearch",  "available": true,  "responseTimeMs": 230,  "timeoutSeconds": 5, "failure": null },
    { "service": "mapDataMain",     "available": false, "responseTimeMs": null, "timeoutSeconds": 6,
      "failure": { "kind": "unexpectedStatus", "statusCode": 502 } },
    { "service": "mapDataFallback", "available": true,  "responseTimeMs": 1830, "timeoutSeconds": 6, "failure": null }
  ]
}
```

- **Order**: `services` is always in this order. `mapDataFallback` is present only when a fallback server is configured.
- **`failure.kind`**: one of `timeout`, `network`, `unexpectedStatus` or `invalidResponse`.
- **`failure.statusCode`**: the HTTP status the service answered, or `null`.
- **No address**: no field holds a server address or any part of the check's request.
- **The page shows the reasons as**:

  | `kind` | Shown as |
  | --- | --- |
  | `timeout` | "No answer within {timeoutSeconds} seconds" |
  | `network` | "No connection" |
  | `unexpectedStatus` | "Unexpected answer: status {statusCode}" |
  | `invalidResponse` | "The answer could not be read" |

## `GET /api/admin/service-errors`

The recorded failures of the last 30 days: the 50 newest, newest first (spec FR-008). The request has no body or query.

**200**:

```json
{
  "total": 73,
  "errors": [
    { "occurredAt": "2026-11-30T12:01:44Z", "service": "mapData",        "server": "main", "kind": "timeout",          "statusCode": null },
    { "occurredAt": "2026-11-30T11:58:10Z", "service": "forecast",       "server": null,   "kind": "unexpectedStatus", "statusCode": 503 },
    { "occurredAt": "2026-11-29T18:20:00Z", "service": "locationSearch", "server": null,   "kind": "network",          "statusCode": null }
  ]
}
```

- **`total`**: every kept error within 30 days, so `total` is at least `errors.length`. When `total` > 50, the page shows "Showing the 50 most recent of {total} errors from the last 30 days.".
- **`service`**: one of `forecast`, `locationSearch` or `mapData`.
- **`server`**: `main` or `fallback` for `mapData`, otherwise `null`.
- **`kind` and `statusCode`**: as in the status answer. A timeout error is shown as "No answer in time", because the time limit of a past request is not stored.

## Not an endpoint

Errors are recorded by the API itself when a user's request meets a service failure (research section 2). No endpoint adds, changes or deletes them.
