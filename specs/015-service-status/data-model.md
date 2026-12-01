# Data Model: Service Status and Error Log (015)

**Date**: 2026-11-30 | **Spec**: [spec.md](spec.md) | **Research**: [research.md](research.md)

## Stored: `ServiceError` (table `ServiceErrors`, migration `AddServiceErrors`)

One failure of an external service during a user's request (spec FR-009). It belongs to no user.

| Column | Type | Null | Rules |
| --- | --- | --- | --- |
| `Id` | `bigint`, identity | No | Primary key. Breaks ties between rows with the same time. |
| `OccurredAtUtc` | `timestamp with time zone` | No | `TimeProvider.GetUtcNow()` when recorded. Indexed (`IX_ServiceErrors_OccurredAtUtc`). |
| `Service` | `varchar(20)` | No | `Forecast`, `LocationSearch` or `MapData` (`ExternalService`, stored as a string). |
| `Server` | `varchar(10)` | Yes | `Main` or `Fallback` (`MapDataServerRole`) for `MapData`; `NULL` for the other services. |
| `Kind` | `varchar(20)` | No | `Timeout`, `Network`, `UnexpectedStatus` or `InvalidResponse` (`FailureKind`, stored as a string). |
| `StatusCode` | `integer` | Yes | The HTTP status the service answered, when there was one; `NULL` for timeouts and connection failures. |

There is deliberately **no column** for a location, coordinates, dates, plan, tags, query or search text, address, user id, email, exception message or stack trace (spec FR-010). `DatabaseSchemaTests` asserts the exact column list.

**Retention** (spec FR-012, research section 4): after every insert, rows with `OccurredAtUtc < now − 30 days` are deleted, then every row outside the 500 newest (`OccurredAtUtc` desc, `Id` desc). Reads also filter to the last 30 days. Nothing else deletes or changes rows, and no endpoint writes them.

**Relationships**: none.

## Not stored: the check result

Built by `ServiceStatusService` for one check and returned by `GET /api/admin/service-status` (spec FR-003 to FR-007). It is never saved.

- **`ServiceStatusReport`**: `CheckedAt` (UTC instant when the check finished), and `Services`, a list of `ServiceCheck` in the order of spec FR-002.
- **`ServiceCheck`**:
  - `Service`: `Forecast`, `LocationSearch`, `MapDataMain` or `MapDataFallback`;
  - `Available` (bool);
  - `ResponseTime` (`TimeSpan`, when available);
  - `TimeLimit` (`TimeSpan`, the service's own limit);
  - `Kind` (`FailureKind`, when unavailable);
  - `StatusCode` (int, when unavailable and the service answered).

## State on the page (frontend)

| Store | States | Notes |
| --- | --- | --- |
| `useServiceStatusStore` | `idle` → `checking` → `loaded` or `error`; Check again or Retry → `checking` | Aborts after 15 s (spec FR-006). A second Check again while `checking` is ignored. The last result stays shown while a new check runs. |
| `useServiceErrorsStore` | `idle` → `loading` → `loaded` or `error`; Retry → `loading` | Aborts after 10 s. Independent of the check (spec FR-008). |

Both stores are reset when the page closes.
