# Research: Service Status and Error Log (015)

**Date**: 2026-11-30 | **Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

Every unknown in the Technical Context is resolved below. Each section gives the decision, why, and what else was looked at.

## 1. Dependencies

- **Decision**: No new NuGet or npm package.
- **Rationale**: The work needs:
  - EF Core and its migrations for the new table;
  - `TimeProvider` for times;
  - `IServiceScopeFactory` for the error writer's own scope;
  - the existing typed HTTP clients for the live check;
  - React, Zustand and React Router on the page.

  All are already used.
- **Alternatives considered**:
  - A health-check package (`AspNetCore.HealthChecks.*`). Rejected: it answers per server for monitoring tools, not for a page with the spec's reasons and time limits. Each check would still need custom code for Overpass and Open-Meteo.

## 2. Where failures are recorded

- **Finding**: Every failure of a real call becomes an `ExternalServiceException`, created in `ExternalServiceJson.Failure` and thrown by the clients. The clients are called by exactly three services:
  - `WeatherForecastService` (forecast);
  - `LocationSearchService` (search and lookup by id);
  - `MapPlacesSearchService` (each map data server attempt, feature 017).

  The integration tests replace the clients with fakes (`FakeForecastClient`, `FakeGeocodingClient`, `FakeMapPlacesClient`) that throw the same exception.
- **Decision**: Record in those three services, where the client call is awaited:
  - In `WeatherForecastService` and `LocationSearchService`: `catch (ExternalServiceException failure) { await errorRecorder.RecordAsync(failure, server: null); throw; }`.
  - In `MapPlacesSearchService`: inside its existing per-attempt catch, with the attempt's `server.Role`. A main server that fails before the fallback answers is therefore recorded too (spec FR-009).
  - `ExternalServiceException`, the clients and `ApiExceptionHandler` do not change.
- **Rationale**:
  - **One place per service**: the same failure is never recorded twice. In particular, the map data failure that `MapPlacesSearchService` rethrows after its last attempt is not recorded again by the exception handler.
  - **Testable**: works with the fakes, so integration tests can prove that a user's failed request is recorded (spec SC-002).
  - **Live check excluded**: the check (section 5) calls the clients directly, not these services, so its results are never recorded (spec FR-007), with no flag or special case.
- **Not recorded**:
  - **Cancelled requests**: these throw `OperationCanceledException`, not `ExternalServiceException`.
  - **The application's own "Too many requests"**: the rate limiter refuses before any client is called.
  - **"Map data service not contacted: no time left"** (feature 017): no server failed, so it is not recorded. When it follows a failed main server, that failure is recorded.

  All of these still go to the API log as before.
- **Alternatives considered**:
  - **Recording inside `ExternalServiceJson.Failure`**: one call site, but it is static and only reachable through the real clients. Integration tests could not show recording, and the live check would need a "do not record" flag.
  - **Recording in `ApiExceptionHandler`**: misses the main map data failure that the fallback hides, and misses failures that a service catches and handles.
  - **A decorator around each client interface**: an extra layer for three call sites (constitution VIII).

## 3. How an error is written

- **Decision**: `ServiceErrorRecorder.RecordAsync` (a singleton behind `IServiceErrorRecorder`, so unit tests of the three services can use a fake) writes through **its own DI scope** (`IServiceScopeFactory.CreateAsyncScope()`, then `ApplicationDbContext`). It adds one `ServiceError` row with `OccurredAtUtc = TimeProvider.GetUtcNow()`, saves, and then applies retention (section 4). Every exception except cancellation of the application stopping is caught and logged once as a warning, `Service error could not be recorded: {ExceptionType}`, and the user's request goes on to throw its original `ExternalServiceException` (spec FR-011). It writes with `CancellationToken.None`, so a user who leaves does not lose a failure that already happened.
- **Rationale**: The request's own `ApplicationDbContext` may hold tracked, unsaved changes. For example, a plan edit reads the forecast before it saves. Calling `SaveChanges` on it from the error recorder would save those changes early or in a half-done state. A separate scope keeps the error write independent, and the constitution's "use `ApplicationDbContext` directly" still holds.
- **Alternatives considered**:
  - **A background queue and writer service**: no wait for the user, but writes are no longer finished when the request ends, so tests would need polling, and errors queued in memory are lost at shutdown. A request that is already failing gets at most one small insert and two indexed deletes (spec SC-006).
  - **`AddDbContextFactory`**: needs singleton options next to the existing scoped `AddDbContext`. That is a larger registration change for the same result.

## 4. Retention (30 days, newest 500)

- **Decision**: After each insert, in the same scope, run two set-based deletes:
  1. `ExecuteDeleteAsync` on rows with `OccurredAtUtc < now − 30 days`;
  2. `ExecuteDeleteAsync` on rows whose `Id` is not among the 500 newest, ordered by `OccurredAtUtc` descending, then `Id` descending.

  Reading the list also filters `OccurredAtUtc >= now − 30 days`, so an old row is never shown even before the next insert removes it.
- **Rationale**: The table can only grow when an error is inserted, so pruning on insert keeps it within 500 rows at all times (spec SC-005) without a scheduled job. An index on `OccurredAtUtc` keeps both deletes cheap.
- **Alternatives considered**:
  - **A hosted cleanup job**: extra moving parts, and between runs the table could exceed 500.
  - **A count check before deleting**: no simpler, and racy with concurrent inserts. The set-based delete tolerates them: two prunes simply remove the same rows.

## 5. The live check

- **Decision**: `ServiceStatusService.CheckAsync` checks every service at the same time (`Task.WhenAll`) through the **same registered clients**, so it uses the same addresses, time limits and agent as users' requests (spec FR-004, Assumptions). Each check measures its own elapsed time with `TimeProvider.GetTimestamp()`. The fixed check point is Vilnius old town (`54.6872, 25.2797`), a constant in the service, never a user's position:

  | Service | Request | Time limit |
  | --- | --- | --- |
  | Weather forecast | `IForecastClient.GetAsync(point, today, today)` (today in Lithuania from `ForecastPeriod`) | `OpenMeteoForecastClient.Timeout` (4 s) |
  | Location search | `IGeocodingClient.SearchAsync("Vilnius")`; any answer, even an empty list, is a correct answer | `OpenMeteoGeocodingClient.Timeout` (5 s) |
  | Map data, each configured server | `IMapPlacesClient.FindAsync(server, server.Timeout, point, 1 km, ["amenity=townhall"])` | the server's configured time (main 6 s, fallback 6 s by default) |

  - **Available**: the call returned.
  - **Unavailable**: it threw `ExternalServiceException`, giving the kind and status code.
  - **Cancellation**: an `OperationCanceledException` from the check's own deadline (section 6) is reported as a timeout for that service.

  The answer also carries each service's time limit in seconds, so the page can say "No answer within N seconds" (spec FR-004).
- **Rationale**: These are the cheapest requests that prove each service can answer users' requests. A one-day forecast, a one-word search, and a 1 km map query for one tag are each far smaller than a real plan's request. Checking through the services of section 2 is avoided on purpose, because they cache answers and record errors. A cached forecast would say "available" for a service that is down.
- **Alternatives considered**:
  - **Overpass `/api/status`**: it shows the server's slots, not whether a query works, and some servers do not provide it.
  - **A plain HEAD request to each base address**: proves only that the host answers, not that the API does.

## 6. One check at a time (spec FR-007) and the 15-second limit (FR-006)

- **Decision**: A singleton `ServiceCheckRunner` holds the running check as a `Task<ServiceStatusReport>`, guarded by a lock.
  - **A request while a check runs** awaits the same task with `WaitAsync(requestToken)`, so a user who leaves cancels only their own wait.
  - **When no check runs**, it starts one in a new DI scope (`IServiceScopeFactory`), resolving `ServiceStatusService` there, with a deadline of 12 seconds (`CancellationTokenSource.CancelAfter`), independent of any request. It then clears the task when the check ends.
  - **Results are not kept**: the next request after the end starts a new check, as the spec wants (no stored "last check").
- **Rationale**:
  - **Within 15 seconds**: the longest per-service limit is 8 s (the largest allowed map data setting), so a 12 s deadline always ends the check, leaving the page's 15 s limit room for the network.
  - **No hammering**: a shared task means many Administrators or repeated clicks cannot run checks in parallel against the external services.
- **Alternatives considered**:
  - **A short-lived cache of the last result**: the spec rules it out ("Opening the page runs a check every time").
  - **A `SemaphoreSlim` that queues checks**: a second request would wait for a full new check instead of sharing the running one.

## 7. API shape

- **Decision**: Two endpoints on a new `AdminServiceStatusController` (`[Authorize(Policy = AuthorizationPolicies.ActiveAdministrator)]`), both `GET`, both answering with response DTOs:
  - `GET /api/admin/service-status`: runs or joins the check, and answers `200` with `{ checkedAt, services: [...] }`.
  - `GET /api/admin/service-errors`: answers `200` with `{ total, errors: [...] }`, the 50 newest within 30 days.

  Full shapes are in [contracts/service-status-api.md](contracts/service-status-api.md). Enum values are camelCase strings, as elsewhere (`forecast`, `locationSearch`, `mapData`, `main`, `fallback`, `timeout`, `network`, `unexpectedStatus`, `invalidResponse`). The two endpoints are separate so the two page sections load and fail independently (spec FR-008).
- **Rationale**: `GET` fits, because the check reads the services' state and changes nothing stored. The existing `ActiveAdministrator` policy already gives `401` to visitors and `403` to Registered and Suspended users, and is covered by the same authorization test style as features 003 and 014. The mapping from `ServiceError` to its DTO is an AutoMapper profile (constitution II).
- **Alternatives considered**: One endpoint for both. Rejected: a slow check would delay the error list, and one failure would hide both sections.

## 8. Data stored

- **Decision**: One table, `ServiceErrors`; details in [data-model.md](data-model.md).
  - **Columns**: `Id` (bigint identity), `OccurredAtUtc` (timestamptz), `Service` (text, 20), `Server` (text, 10, nullable), `Kind` (text, 20) and `StatusCode` (int, nullable).
  - **Index**: on `OccurredAtUtc`.
  - **Enums**: stored as strings.
  - **Migration**: `AddServiceErrors`.
- **Rationale**: The columns are exactly the spec's allowed fields (FR-009, FR-010), and there is no column where user data could go. Strings make the rows readable in the database and stable if an enum is reordered.
- **Alternatives considered**: Storing the exception message. Rejected: it adds nothing beyond kind and status, and any future change to the message could leak data.

## 9. Frontend structure

- **Decision**:
  - **Page**: `pages/ServiceStatusPage.tsx` at `/admin/status`, inside `SignedInOnly` and `AdministratorOnly` like `/admin/users`.
  - **Navigation**: "Service status" in `topNavigation.tsx` after Home and before Categories.
  - **After login**: `loginDestination.ts` returns `/admin/status` for an Active Administrator without a safe return address.
  - **API**: `api/serviceStatusApi.ts`.
  - **Stores**: `useServiceStatusStore.ts` (check, Check again, Retry; 15 s abort) and `useServiceErrorsStore.ts` (list, Retry; 10 s abort).
  - **Components**: `serviceStatusSection.tsx` and `serviceErrorsSection.tsx`, each with its table and cards.
  - **Helpers**: `serviceText.ts` (service names and failure reasons, shared by both sections) and the error time in `formatSavedAt.ts` (`formatErrorTime`, `formatCheckedAt`).
  - **Timeout**: `startTimeout` in `timedRequest.ts` gains an optional time in milliseconds, so the check can wait 15 s.
- **Rationale**: This follows features 003 and 014 (admin page, guard, store per list, status regions). Tables and cards reuse the `saved-plans` card styles, as the accounts table does (`class="saved-plans service-list"`). Every time on the page is in Lithuanian time through the same formatter as saved plans.
- **Alternatives considered**: One store for both sections. Rejected: the sections load and fail independently (FR-008).

## 10. Tests

- **Backend unit tests**:
  - `ServiceStatusServiceTests` with the recording clients: available with a response time from a fixed `TimeProvider`; each failure kind; the map row only for configured servers; the fixed check point; and no user data.
  - `ServiceCheckRunnerTests`: concurrent calls share one check; a new call after the end starts a new check.
  - `MapPlacesSearchService` and `WeatherForecastService` / `LocationSearchService` tests: a failure calls the error recorder with the right server and is rethrown unchanged; a cancelled request does not call it.
- **Backend integration tests**, using the real PostgreSQL:
  - **Authorization**: the status and errors endpoints answer 401 to a visitor, and 403 to an Active Registered User, a Suspended Registered User and a Suspended Administrator; no check runs (fake call counts unchanged).
  - **Status**: checks with scripted fake answers; map data fallback row only when configured.
  - **Errors**: newest first, at most 50, `total`, the 30-day filter.
  - **Recording**:
    - a failing forecast, location search and map data request each add a row;
    - the main-then-fallback success adds the main server's row;
    - the live check adds none;
    - a database failure while recording does not change the user's 503 (a `DbCommandInterceptor` that throws on `INSERT INTO "ServiceErrors"`).
  - **Retention**: rows older than 30 days and beyond 500 are removed on insert.
  - **Schema**: the table has exactly the six columns (`DatabaseSchemaTests`).
- **Frontend tests**:
  - **Page**: the page states (loading, available, unavailable reasons, server error with Retry, Check again disabled while checking, errors empty, more than 50, error with Retry).
  - **Access**: navigation by role; login destination; the route guards.
  - **Keyboard, accessibility and 320 px**: the CSS rules.

  As in features 014 and 016, the shared PostgreSQL database means integration tests never assert on table totals of other tests' rows. They read back their own rows by the fake clock's time.
