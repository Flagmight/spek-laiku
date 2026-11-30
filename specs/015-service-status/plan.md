# Implementation Plan: 015-service-status

**Branch**: `015-service-status` | **Date**: 2026-11-30 | **Spec**: [specs/015-service-status/spec.md](spec.md)

**Input**: Feature specification from `/specs/015-service-status/spec.md`

## Summary

An Active Administrator gets a **Service status** page (`/admin/status`). It is in the navigation after Home and opens by default after the Administrator logs in. It has two sections:

- **Services**: checks the weather forecast, location search and each configured map data server live, and shows each as "✓ Available" with its response time or "✗ Unavailable" with the reason.
- **Recent errors**: lists the 50 newest failures of those services during users' real requests. The errors are kept in a new `ServiceErrors` table for 30 days and at most 500 rows, without user data (project FR-030, FR-043, FR-040).

**Backend** ([research.md](research.md)):

- **Recording** (sections 2 to 4):
  - A new `ServiceErrorRecorder` service is called from the three services that call the external clients (`WeatherForecastService`, `LocationSearchService`, `MapPlacesSearchService`), with the map data server's role.
  - It writes each failure through its own DI scope and prunes the table after each insert.
  - A failure to record is logged and never changes the user's answer.
- **Live check** (sections 5 and 6):
  - A new `ServiceStatusService` checks every service at the same time through the same registered clients, with fixed, tiny requests around a constant point in Vilnius, and times each with `TimeProvider`.
  - A singleton `ServiceCheckRunner` makes concurrent requests share one running check, with a 12-second deadline.
  - Check results are never recorded.
- **API** (section 7): `AdminServiceStatusController`, under the existing `ActiveAdministrator` policy, with `GET /api/admin/service-status` and `GET /api/admin/service-errors` ([contract](contracts/service-status-api.md)).
- **Migration**: `AddServiceErrors` ([data-model.md](data-model.md)).

**Frontend** (research section 9):

- `ServiceStatusPage` with a Services section and a Recent errors section, each with its own Zustand store, API calls, loading, error and Retry.
- Tables on desktop and cards on phones, as on User accounts.
- The navigation item, the route guard, and the Administrator's after-login destination.

## Technical Context

**Language/Version**: C# on .NET 10 (ASP.NET Core Web API); TypeScript with React 19 and Vite. Unchanged.

**Primary Dependencies**: Existing only. Backend: EF Core 10 with Npgsql, ASP.NET Core Identity, AutoMapper, the typed `HttpClient`s of features 004, 006, 007 and 017. Frontend: React, React Router, Zustand. Tests: xUnit, `Microsoft.AspNetCore.Mvc.Testing` with Testcontainers PostgreSQL (`PostgreSqlApiFactory` and its fake clients and `FixedTimeProvider`), `CapturingLoggerProvider`; Vitest and React Testing Library. **No new NuGet or npm package** (research section 1).

**Storage**: PostgreSQL. **New table `ServiceErrors`, migration `AddServiceErrors`** ([data-model.md](data-model.md)). No other table changes.

**Testing**:

- **Backend unit tests** (`backend/tests/SpekLaiku.UnitTests/`):
  - `ServiceStatusServiceTests`, with the existing recording clients given an `OnCall` action (forecast and geocoding, like the map client) and the `FixedTimeProvider`s made to control `GetTimestamp` (tasks T027):
    - all available, with response times from a `FixedTimeProvider`;
    - each failure kind and status code per service;
    - a timeout reports the service's time limit;
    - the map data fallback row only when configured;
    - the requests use the fixed point, today's date, "Vilnius" and `amenity=townhall`, never anything else.
  - `ServiceCheckRunnerTests`:
    - two calls during one check get the same result from one check;
    - a call after the check ends starts a new one;
    - a cancelled request does not cancel the check for the others.
  - Additions to `WeatherForecastServiceTests`, `LocationSearchServiceTests` and `MapPlacesSearchServiceTests`:
    - a client failure calls the error recorder once (with `Main` or `Fallback` for map data) and is rethrown unchanged;
    - the main failure is recorded when the fallback answers;
    - a cancelled request records nothing;
    - a cached answer records nothing.
  - `ServiceErrorMappingTests`: the AutoMapper profile is valid, and enums map to the contract's camelCase values.
- **Backend integration tests** (`backend/tests/SpekLaiku.IntegrationTests/`, real PostgreSQL):
  - `ServiceStatusAuthorizationTests`: both endpoints answer 401 to a visitor, and 403 to an Active Registered User, a Suspended Registered User and a Suspended Administrator. No fake client is called and no row is added.
  - `ServiceStatusEndpointTests`:
    - available and unavailable rows from scripted fakes, in order;
    - `timeoutSeconds` per service;
    - no fallback row without a fallback server;
    - a fallback row with one (`WithWebHostBuilder` setting `MapData:FallbackServer`);
    - the answer holds no address;
    - the check adds no `ServiceErrors` row.
  - `ServiceErrorsEndpointTests`:
    - newest first;
    - at most 50, with `total` counting all within 30 days;
    - a row older than 30 days is not listed;
    - server `null` for non-map services;
    - an empty list.
  - `ServiceErrorRecordingTests`:
    - a failing forecast on Places and forecast, a failing location search, and a failing map data server each add one row with the right service, server, kind and status code, at the fake clock's time;
    - main fails and fallback answers: one `Main` row and the user gets places;
    - a database failure while recording (a `DbCommandInterceptor` throwing on the insert) leaves the user's answer an unchanged 503, and logs the warning without user data.
  - `ServiceErrorRetentionTests`: inserting after seeding rows 31 days old removes them; inserting the 501st removes the oldest, so the table holds 500.
  - `DatabaseSchemaTests` addition: `ServiceErrors` has exactly `Id`, `OccurredAtUtc`, `Service`, `Server`, `Kind` and `StatusCode`, and an index on `OccurredAtUtc`.
- **Frontend tests** (`frontend/src/tests/`):
  - `serviceStatusApi.test.ts`: the answers map; 401 and 403 are handled like the other admin APIs; any other status throws `ApiError`.
  - `useServiceStatusStore.test.ts` and `useServiceErrorsStore.test.ts`: loading, loaded, error, Retry, Check again ignored while checking, the 15 s and 10 s aborts.
  - `serviceText.test.ts`: names and reasons ("No answer within 6 seconds", "Unexpected answer: status 502", and the others).
  - `ServiceStatusPage.test.tsx`:
    - the heading and tab title;
    - "Checking services…" announced;
    - rows with ✓ or ✗ and words, the response time "0.4 s" and "Checked at 14:05";
    - Check again disabled while checking, with focus kept;
    - the server error with Retry;
    - Recent errors: loading, the list with Lithuanian times and servers, "Showing the 50 most recent of N…", empty, and error with Retry;
    - the two sections fail independently.
  - Access tests in `loginDestination` and navigation tests:
    - an Administrator lands on `/admin/status` without a return address and on the return address with one;
    - the navigation order for Active Administrators;
    - the route guards for visitor, Registered and Suspended users.
  - Additions to `keyboard.test.tsx`, `accessibility.test.tsx` and `responsive.test.tsx`: the admin navigation order now includes "Service status"; Check again and Retry are reachable; status words; the 320 px card rules.

**Target Platform**: The same as the rest of the application.

**Project Type**: Web application (ASP.NET Core API and React SPA).

**Performance Goals**:

- The whole check ends within 12 seconds on the server, and the page gives up after 15.
- Recording adds one small insert and two indexed deletes to a request that is already failing.

**Constraints**:

- **No user data**: nothing from a user's request reaches the table, the logs or the check (spec FR-010).
- **No server addresses** in any answer (FR-002).
- **Classes**: each production C# class under 200 lines.
- **Retention**: at most 500 rows, none older than 30 days.

**Scale/Scope**:

- **Backend new**: 1 entity, 1 configuration, 1 migration, 4 services or classes (`ServiceErrorRecorder`, `ServiceStatusService`, `ServiceCheckRunner`, the report record), 1 controller, 4 DTOs, 1 mapping profile.
- **Backend changed**: 3 services.
- **Frontend new**: 1 page, 2 components, 2 stores, 1 API module, 1 helper.
- **Frontend changed**: navigation, routes, login destination, styles.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
| --- | --- | --- |
| I. Code quality | Each class has one responsibility: recording, checking, sharing the running check, HTTP. All under 200 lines. Names say what they do. | Pass |
| II. Architecture | The controller only calls services and maps DTOs. Retention and the check rules live in services. Services use `ApplicationDbContext` directly; the error recorder takes its own scope, not a repository. External calls go only through the existing clients. Everything is async. Entities are never returned. The mapping is an AutoMapper profile. The schema change is the migration `AddServiceErrors`. | Pass |
| III. Testing | Unit and integration tests for recording, retention, the check and both endpoints. Authorization tests for every role on both endpoints. Fakes only, never the live services. Frontend tests for loading, success, empty, error and Retry states. | Pass |
| IV. Security | The `ActiveAdministrator` policy is enforced on the server. No user data or server address is stored, returned or logged. Recording failures are logged without details. Expected failures still go through `ApiExceptionHandler`, which stays the one place that turns failures into responses. `ServiceErrorRecorder`'s own `catch` turns nothing into a response: it only stops a failed side effect (saving the error row) from changing the user's request (spec FR-011), and logs it once. | Pass |
| V. Version control | Branch `015-service-status` from an updated `main`. Small conventional commits per phase. The PR lists the migration and has screenshots. | Pass |
| VI. Documentation | `docs/ux-design.md` (spec FR-018), the README (new "Service status" section, the migration list, the after-login destination) and `docs/architecture.md` are updated in this PR. | Pass |
| VII. AI-assisted development | Approved spec, plan and tasks before code. `/code-review` (and `/security-review`, because the feature stores data and adds admin endpoints) are recorded in the PR. | Pass |
| VIII. Simplicity | No package, job scheduler, queue or decorator. Retention on insert, one shared task for the check. | Pass |

**Post-design re-check (after Phase 1)**: Still passes. The data model has no user-related column, the contract returns no address, and the only new dependency is on existing infrastructure.

## Project Structure

### Documentation (this feature)

```text
specs/015-service-status/
├── spec.md
├── plan.md                         # This file
├── research.md                     # Phase 0 decisions
├── data-model.md                   # ServiceErrors table and the check result
├── quickstart.md                   # Manual checks
├── contracts/
│   └── service-status-api.md       # GET /api/admin/service-status and /api/admin/service-errors
├── checklists/
│   └── requirements.md
└── tasks.md                        # Created by /speckit-tasks
```

### Source Code (repository root)

```text
backend/src/SpekLaiku.Api/
├── Entities/ServiceError.cs                       # NEW: one recorded failure
├── Data/ServiceErrorConfiguration.cs              # NEW: columns, lengths, index; ApplicationDbContext gains DbSet
├── Migrations/<timestamp>_AddServiceErrors.cs     # NEW (generated)
├── Services/
│   ├── IServiceErrorRecorder.cs                   # NEW: RecordAsync(failure, server), so tests can fake it
│   ├── ServiceErrorRecorder.cs                    # NEW: singleton, writes in its own scope, applies retention
│   ├── ServiceErrorListService.cs                 # NEW: scoped, the 50 newest within 30 days and the total
│   ├── ServiceErrorRetention.cs                   # NEW: 30 days, 500 kept, 50 shown
│   ├── ServiceStatusService.cs                    # NEW: the live check of each service
│   ├── ServiceStatusReport.cs                     # NEW: the check result records
│   ├── ServiceCheckRunner.cs                      # NEW: singleton, one running check shared
│   ├── WeatherForecastService.cs                  # CHANGED: records forecast failures
│   ├── LocationSearchService.cs                   # CHANGED: records location search failures
│   └── MapPlacesSearchService.cs                  # CHANGED: records each failed map data attempt with its server
├── Controllers/AdminServiceStatusController.cs    # NEW
├── DTOs/Responses/ServiceStatusResponse.cs, ServiceCheckResponse.cs,
│   ServiceErrorListResponse.cs, ServiceErrorResponse.cs   # NEW
├── Mapping/ServiceStatusMappingProfile.cs         # NEW
└── Program.cs                                     # CHANGED: registrations

backend/tests/SpekLaiku.UnitTests/      ServiceStatusServiceTests.cs, ServiceCheckRunnerTests.cs, ServiceErrorMappingTests.cs (NEW);
                                        Recording*Client.cs, WeatherForecastServiceTests.cs, LocationSearchServiceTests.cs,
                                        MapPlacesSearchServiceTests.cs (CHANGED)
backend/tests/SpekLaiku.IntegrationTests/ ServiceStatusAuthorizationTests.cs, ServiceStatusEndpointTests.cs,
                                        ServiceErrorsEndpointTests.cs, ServiceErrorRecordingTests.cs,
                                        ServiceErrorRetentionTests.cs (NEW); DatabaseSchemaTests.cs, Fake*Client.cs (CHANGED)

frontend/src/
├── api/serviceStatusApi.ts                        # NEW
├── types/serviceStatus.ts                         # NEW
├── stores/useServiceStatusStore.ts, useServiceErrorsStore.ts   # NEW
├── helpers/serviceText.ts                         # NEW: names and reasons
├── helpers/formatSavedAt.ts                       # CHANGED: formatErrorTime, formatCheckedAt
├── helpers/timedRequest.ts                        # CHANGED: optional time limit
├── helpers/loginDestination.ts                    # CHANGED: Administrator → /admin/status
├── components/serviceStatusSection.tsx, serviceErrorsSection.tsx   # NEW
├── components/topNavigation.tsx, appRoutes.tsx    # CHANGED
├── pages/ServiceStatusPage.tsx                    # NEW
├── styles.css                                     # CHANGED: service-list cards/table if needed
└── tests/                                         # as listed under Testing

README.md, docs/ux-design.md, docs/architecture.md # CHANGED
```

**Structure Decision**: The existing web application layout. Backend code goes in `Entities/`, `Data/`, `Services/`, `Controllers/`, `DTOs/` and `Mapping/`, as `AGENTS.md` describes. Frontend code goes in `pages/`, `components/`, `stores/`, `api/` and `helpers/`.

## Implementation phases (for /speckit-tasks)

1. **Setup**: branch check and baseline.
2. **Foundation**: entity, configuration, migration, `ServiceErrorRecorder` with retention, the DTOs and mapping, and the frontend types, API module and text helpers.
3. **US2, Recent errors**: recording in the three services, the errors endpoint, and the Recent errors section. Recording comes first, because it is what fills the list.
4. **US1, Services**: `ServiceStatusService`, `ServiceCheckRunner`, the status endpoint and the Services section.
5. **US3, Access**: authorization tests on both endpoints, the route guard and the navigation item.
6. **US4, After login**: the login destination.
7. **US5, Keyboard, screen reader and phone**: tests and CSS.
8. **Polish**: docs, full checks, diff review, `/code-review` and `/security-review`, walkthrough, screenshots, PR description.

## Complexity Tracking

No constitution violations. Nothing to justify.
