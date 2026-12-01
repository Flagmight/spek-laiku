# Tasks: Service Status and Error Log

**Input**: Design documents from `specs/015-service-status/`

**Prerequisites**: plan.md ✓, spec.md ✓, research.md ✓, data-model.md ✓, contracts/service-status-api.md ✓, quickstart.md ✓

**Tests**: Required. Constitution III makes automated backend and frontend tests mandatory, including an authorization test for each protected operation. Each story phase includes its tests.

**Organization**:

- **Phase 1**: setup and baseline.
- **Phase 2**: the foundation: the table, the recorder with retention, the list service, the DTOs, and the frontend types, API and text helpers. After it the app behaves as before; nothing records yet.
- **Phases 3 to 7**: one phase per user story:
  - **US2, Recent errors (P1)**: first, because recording is what fills the list, and the page is created here.
  - **US1, Services (P1)**.
  - **US3, Access (P1)**: its tests run against both finished endpoints.
  - **US4, After login (P2)**.
  - **US5, Keyboard, screen reader and phone (P2)**.
- **Phase 8**: polish.

Each phase ends at a reviewable checkpoint. Stop after each phase for a diff review. Commit and push only on request.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on other incomplete tasks in this phase).
- **[Story]**: The user story the task belongs to ([US1] to [US5]).

## Shared test notes

- **Shared database**: integration tests share one `PostgreSqlApiFactory` (collection `PostgreSqlCollection.Name`). Other tests also record service errors into `ServiceErrors`, so never assert on table totals. Identify a test's own rows by setting `factory.Clock` to a unique instant first (for example a minute no other test uses) and reading rows by `OccurredAtUtc`.
- **Fakes**:
  - `factory.Forecast.ScriptFailure(lat, lon, kind)`;
  - `factory.Geocoding.ScriptFailure(text, kind)` and `ScriptGetFailure(id, kind)`;
  - `factory.MapPlaces.ScriptFailure(lat, lon, kind[, role])`.

  An unscripted forecast position answers as a broken service. The live check uses the fixed point `ServiceStatusService.CheckLatitude` / `CheckLongitude` and the search text `ServiceStatusService.CheckSearchText`; script those to make the check available.
- **Accounts**: `factory.CreateSignedInUserAsync(role: …, status: …)` and `factory.CreateUserAsync(...)`, as in `AdminAccountsAuthorizationTests.cs`. A fallback map data server is set with `factory.WithWebHostBuilder(b => b.UseSetting("MapData:FallbackServer", …))`, as in `MapDataFallbackTests.cs`.
- **Logs**: `CapturingLoggerProvider` through `factory.WithWebHostBuilder`, as in `AdminAccountLogTests.cs`.
- **Frontend**: `routeFetch`, `jsonResponse`, `signedInUser("Administrator")`, `renderApp(...)` and `renderAppWithLocation(...)` from `frontend/src/tests/renderApp.tsx`. Every new store is reset in `frontend/src/tests/setup.ts`.
- **Vitest cold start**: the first `npm test` of a session may fail with "Failed to start forks worker". Re-run it once.
- **Commit messages**: use `git commit -F <file>`.

---

## Phase 1: Setup

- [x] T001 Confirm the branch `015-service-status` is based on the current `origin/main`:
  - run `git fetch`, `git log origin/main..HEAD` and `git log HEAD..origin/main`;
  - check `git status`, which should show only `specs/015-service-status/` (and `.specify/feature.json` if tracked).

  Record the result here.
  - Result (2026-11-30): the branch is one commit ahead of `origin/main` (`5d22ca7`, PR #23), the spec commit `6c0b32b` made at the user's request, and none behind. `git status` is clean.
- [x] T002 Run the baseline checks one at a time in the foreground and record the counts here for T041:
  - from the repository root: `dotnet build SpekLaiku.slnx`, `dotnet test SpekLaiku.slnx` and `dotnet format SpekLaiku.slnx --verify-no-changes`;
  - from `frontend/`: `npm run lint`, `npm run format:check`, `npm test` and `npm run build`.

  The expected numbers, from feature 018: 829 unit, 527 integration, 100 frontend files and 1524 tests.
  - Result (2026-11-30): all passing.
    - **Backend**: build with 0 warnings; **829 unit** and **527 integration** tests; format clean.
    - **Frontend**: lint and `format:check` clean; **100 files and 1524 tests**; build clean.

**Checkpoint**: The branch is current and all checks are green.

---

## Phase 2: Foundational (table, recorder, list, DTOs, frontend types)

**Purpose**: Everything both stories build on. Nothing calls the recorder yet.

- [x] T003 Create `backend/src/SpekLaiku.Api/Entities/ServiceError.cs`, a class with:
  - `long Id`;
  - `DateTimeOffset OccurredAtUtc`;
  - `ExternalService Service`;
  - `MapDataServerRole? Server`;
  - `FailureKind Kind`;
  - `int? StatusCode`.

  Add an XML comment saying it holds no user data (spec FR-010).
- [x] T004 Create `backend/src/SpekLaiku.Api/Data/ServiceErrorConfiguration.cs` (`IEntityTypeConfiguration<ServiceError>`), following data-model.md exactly:
  - table `ServiceErrors`, key `Id` as an identity column;
  - `OccurredAtUtc` required;
  - `Service` stored as a string, `varchar(20)`, required;
  - `Server` stored as a string, `varchar(10)`, nullable;
  - `Kind` stored as a string, `varchar(20)`, required;
  - `StatusCode` nullable;
  - index `IX_ServiceErrors_OccurredAtUtc` on `OccurredAtUtc`.

  Then in `Data/ApplicationDbContext.cs`, add `DbSet<ServiceError> ServiceErrors` and `builder.ApplyConfiguration(new ServiceErrorConfiguration())`.
- [x] T005 Add the migration from the repository root:

  ```powershell
  dotnet ef migrations add AddServiceErrors --project .\backend\src\SpekLaiku.Api
  ```

  - **Connection string**: the design-time host needs a non-empty connection string. Set a placeholder in the same terminal first (`$env:ConnectionStrings__DefaultConnection = "Host=localhost;Database=placeholder"`); `migrations add` does not connect.
  - **Check the generated migration**: it only creates `ServiceErrors` and its index, and touches no other table.
  - **Generated files**: do not edit the generated `*.Designer.cs` or the model snapshot by hand.
- [x] T006 Create the recorder in `backend/src/SpekLaiku.Api/Services/`:
  - **`ServiceErrorRetention.cs`**: a static class with `Days = 30`, `MaxKept = 500` and `Shown = 50`.
  - **`IServiceErrorRecorder.cs`**: `Task RecordAsync(ExternalServiceException failure, MapDataServerRole? server)`.
  - **`ServiceErrorRecorder.cs`**: a sealed class, registered as a singleton, built from `(IServiceScopeFactory scopes, TimeProvider clock, ILogger<ServiceErrorRecorder> logger)`. `RecordAsync`:
    1. creates an async scope and resolves `ApplicationDbContext`;
    2. adds a `ServiceError` with `OccurredAtUtc = clock.GetUtcNow()`, `failure.Service`, `server` (only when `failure.Service == ExternalService.MapData`, otherwise `null`), `failure.Kind` and `failure.StatusCode`;
    3. calls `SaveChangesAsync(CancellationToken.None)`;
    4. runs two `ExecuteDeleteAsync` deletes (research section 4): `OccurredAtUtc < now - 30 days`, and `Id` not in the 500 newest ordered by `OccurredAtUtc` desc, then `Id` desc.

    The whole body is in a `try` whose `catch (Exception exception)` logs exactly one warning, `"Service error could not be recorded: {ExceptionType}"` with `exception.GetType().Name`, and returns without throwing (spec FR-011).
  - **Comment**: one class comment citing research sections 3 and 4 (own scope, so the request's tracked changes are never saved).
  - **Registration**: `builder.Services.AddSingleton<IServiceErrorRecorder, ServiceErrorRecorder>()` in `Program.cs`.
- [x] T007 Create the list service, the DTOs and the mapping:
  - **`backend/src/SpekLaiku.Api/Services/ServiceErrorListService.cs`**: scoped, built from `(ApplicationDbContext db, TimeProvider clock)`. `Task<ServiceErrorListing> ListRecentAsync(CancellationToken)` returns the rows with `OccurredAtUtc >= now - 30 days`, newest first (then `Id` desc), at most `ServiceErrorRetention.Shown`, read with `AsNoTracking`, together with the count of all such rows. `ServiceErrorListing` is a record `(int Total, IReadOnlyList<ServiceError> Errors)`. Register it with `AddScoped`.
  - **`backend/src/SpekLaiku.Api/DTOs/Responses/ServiceErrorResponse.cs`**: `DateTimeOffset OccurredAt`, `string Service`, `string? Server`, `string Kind`, `int? StatusCode`.
  - **`ServiceErrorListResponse.cs`**: `int Total`, `IReadOnlyList<ServiceErrorResponse> Errors`.
  - **`backend/src/SpekLaiku.Api/Mapping/ServiceStatusMappingProfile.cs`**: maps `ServiceError` to `ServiceErrorResponse` with the camelCase values of the contract (`forecast`, `locationSearch`, `mapData`; `main`, `fallback`; `timeout`, `network`, `unexpectedStatus`, `invalidResponse`), and `ServiceErrorListing` to `ServiceErrorListResponse`. Put the enum-to-name mapping in small static methods, never business rules (constitution II).
- [x] T008 [P] Add the backend unit tests in `backend/tests/SpekLaiku.UnitTests/`:
  - **`RecordingServiceErrorRecorder.cs`**: a test double that implements `IServiceErrorRecorder` and keeps a list of `(ExternalServiceException Failure, MapDataServerRole? Server)`.
  - **`ServiceErrorMappingTests.cs`**: the profile configuration is valid; every enum value maps to its contract name; `Server` is `null` when `null`; `Total` and the order are kept.
- [x] T009 [P] Add the backend integration tests in `backend/tests/SpekLaiku.IntegrationTests/`:
  - **`DatabaseSchemaTests.cs`**: `ServiceErrors` has exactly the columns `Id`, `OccurredAtUtc`, `Service`, `Server`, `Kind` and `StatusCode` with the types and nullability of data-model.md, and the index `IX_ServiceErrors_OccurredAtUtc`.
  - **`ServiceErrorRetentionTests.cs`**, resolving `IServiceErrorRecorder` from `factory.Services`:
    1. Seed rows 31 days before the clock, record one: the old rows are gone and the new one is kept.
    2. Seed 500 rows newer than 30 days (with a unique clock range), record one more: exactly 500 rows remain, and the oldest seeded row is gone.
    3. Recording a `Forecast` failure with a `Main` server stores `Server = NULL`.
    4. A database failure while saving (a `DbCommandInterceptor` that throws on `INSERT INTO "ServiceErrors"`, added with `WithWebHostBuilder`) does not throw out of `RecordAsync`, and logs the one warning, without the exception message.
- [x] T010 [P] Add the frontend foundation in `frontend/src/`:
  - **`types/serviceStatus.ts`**: types for the two answers of the contract.
  - **`api/serviceStatusApi.ts`**: `getServiceStatus(signal?)` (`GET /api/admin/service-status`) and `getServiceErrors(signal?)` (`GET /api/admin/service-errors`). Each returns the parsed body on 200 and throws `ApiError(status)` otherwise, as `listAccounts` does.
  - **`helpers/serviceText.ts`**:
    - `serviceName(service)`: "Weather forecast (Open-Meteo)", "Location search (Open-Meteo)", "Map data (main server)", "Map data (fallback server)"; for an error row, "Map data" for `mapData`.
    - `checkFailureText(failure, timeoutSeconds)`: "No answer within N seconds", "No connection", "Unexpected answer: status 502", "The answer could not be read".
    - `errorFailureText(kind, statusCode)`: the same words, except "No answer in time" for a timeout.
    - `responseTimeText(ms)`: "0.4 s", with one decimal and a dot.
    - `serverText(server)`: "Main" or "Fallback".
  - **`helpers/formatSavedAt.ts`**: add `formatErrorTime(iso)` → "Mon 30 Nov 2026 at 14:05" and `formatCheckedAt(iso)` → "14:05", both in Lithuanian time through the existing `savedAtText`.
  - **`helpers/timedRequest.ts`**: `startTimeout(controller, ms = planRequestTimeoutMs)`, and export `serviceCheckTimeoutMs = 15_000`.
  - **Tests**: `tests/serviceStatusApi.test.ts`, `tests/serviceText.test.ts`, and additions to `tests/formatSavedAt.test.ts` (a winter and a summer time).
- [x] T011 Run the backend build and tests, `dotnet format --verify-no-changes`, and the frontend lint, `format:check`, tests and build. All must pass.
  - Result (2026-11-30): all passing.
    - **Backend**: **842 unit** (829 + 13) and **533 integration** (527 + 6) tests. `dotnet format` first reported Windows line endings in the generated migration files; `dotnet format whitespace` on those three files fixed them, with no content change.
    - **Frontend**: **102 files and 1555 tests** (1524 + 31).
  - Notes on Phase 2 (2026-11-30):
    - **Time type**: `ServiceError.OccurredAtUtc` is a UTC `DateTime`, like `GeneratedSchedule` and `SavedPlan`. It is still stored as `timestamp with time zone`, as data-model.md says.
    - **Identity column**: `Id` is an identity column (`IDENTITY ALWAYS`).
    - **Test clock**: the integration factory registers `ServiceErrorRecorder` and `ServiceErrorListService` with its `Clock`, as it already does for the saved plan services.
    - **T009 test 3**: tested with a location search failure given a `Main` server, which is stored without a server.

**Checkpoint**: The table exists, the recorder and list work and are tested, and nothing records yet. Stop for review.

---

## Phase 3: User Story 2 - See the recent service errors (Priority: P1)

**Goal**: Every service failure during a user's request is recorded, and the Administrator sees the newest 50 on a new Service status page (spec FR-008 to FR-012).

**Independent Test**: Make the forecast fail on Places and forecast as a user. As an Administrator, open `/admin/status`: Recent errors lists it first, with its time, service and reason, and nothing about the user.

### Backend for User Story 2

- [x] T012 [US2] In `backend/src/SpekLaiku.Api/Services/WeatherForecastService.cs`:
  - add `IServiceErrorRecorder errorRecorder` to the constructor;
  - wrap only the `forecastClient.GetAsync(...)` call in `try { … } catch (ExternalServiceException failure) { await errorRecorder.RecordAsync(failure, server: null); throw; }`;
  - leave the cached path unchanged (a cached answer records nothing);
  - add a comment line citing feature 015 FR-009.
- [x] T013 [US2] In `backend/src/SpekLaiku.Api/Services/LocationSearchService.cs`, do the same for `geocodingClient.SearchAsync` in `SearchAsync` and for `geocodingClient.GetAsync` in `FindAsync`.
- [x] T014 [US2] In `backend/src/SpekLaiku.Api/Services/MapPlacesSearchService.cs`:
  - add `IServiceErrorRecorder errorRecorder`;
  - in the existing `catch (ExternalServiceException failure) when (failure.Service == ExternalService.MapData)`, call `await errorRecorder.RecordAsync(failure, server.Role)` before `lastFailure = failure;`;
  - do not record the "no time left" case or the final rethrow (research section 2);
  - update the class comment.
- [x] T015 [US2] Update the unit tests in `backend/tests/SpekLaiku.UnitTests/`:
  - **Construction sites**: pass a `RecordingServiceErrorRecorder` everywhere the three services are built by hand: `WeatherForecastServiceTests`, `LocationSearchServiceTests`, `MapPlacesSearchServiceTests`, `NearbyPlacesServiceTests`, `PlanForecastServiceTests`, `PlanPlacesServiceTests`, `PlanRecheckServiceTests`, `PlanSetupServiceTests`, and any other the compiler finds.
  - **New tests**:
    - a forecast failure records once, with `Server` null, and the same exception is rethrown;
    - a cached forecast records nothing;
    - a search failure and a lookup failure each record once;
    - a map data main failure followed by a fallback answer records one `Main` entry and returns the places;
    - both servers failing records `Main` then `Fallback` and throws the last failure;
    - a cancelled request (`OperationCanceledException`) records nothing;
    - "no time left" records nothing.
  - Result (2026-11-30): 10 construction sites updated. There are 14 new tests:
    - **Map data**: 7 tests (main answers; main fails then fallback answers; both fail; cancelled; another service's failure; no time for the fallback; no time at start).
    - **Forecast**: 3 tests (failure recorded and rethrown unchanged, cached, cancelled).
    - **Location search**: 4 tests (search failure, lookup failure, cached, cancelled).

    The cancelled tests needed the `OnCall` action that T027 plans for the forecast and geocoding recording clients, so it was added here. `LocationSearchService` wraps both client calls in one private `RecordingFailuresAsync` helper.
- [x] T016 [US2] Create `backend/src/SpekLaiku.Api/Controllers/AdminServiceStatusController.cs`:
  - `[ApiController]`, `[Route("api/admin")]`, `[Authorize(Policy = AuthorizationPolicies.ActiveAdministrator)]`, with the `ProducesResponseType` attributes of `AdminAccountsController` (401, 403, 500);
  - built from `(ServiceErrorListService errors, IMapper mapper)`;
  - `[HttpGet("service-errors")]` returns `Ok(mapper.Map<ServiceErrorListResponse>(await errors.ListRecentAsync(cancellationToken)))`.
- [x] T017 [US2] Add the integration tests in `backend/tests/SpekLaiku.IntegrationTests/`:
  - **`ServiceErrorsEndpointTests.cs`**, as an Active Administrator:
    - newest first, the fields as in the contract, `server` `null` for non-map services;
    - with 51 rows in the last 30 days (seeded at a unique clock range), 50 errors and `total` at least 51, and the oldest seeded row not in the list;
    - a row 31 days old is not listed;
    - the answer holds no field other than the five of the contract.
  - **`ServiceErrorRecordingTests.cs`**:
    1. Forecast failure on `POST /api/plan-forecast` (503 as before): one `Forecast` row with the scripted kind at the clock's time.
    2. Location search failure on `GET /api/locations?query=…`: one `LocationSearch` row.
    3. Map data main `UnexpectedStatus` and fallback answering (`MapData:FallbackServer` set): the user gets 200 with places, and one `MapData`/`Main` row with the status code.
    4. Both map servers failing: two rows, `Main` and `Fallback`, and the user gets 503.
    5. A rate-limited request (429 from the API's own limiter) adds no row. Use `factory.WithWebHostBuilder(b => b.UseSetting("RateLimiting:PlanSetup:PermitLimit", "1"))`, as `PlanSetupRateLimitTests.cs` does: send two location searches whose fake answer fails, and check that only the first adds a row.
    6. A database failure while recording (interceptor as in T009) leaves the user's answer an unchanged 503.
    7. No stored row contains the test's position, dates, search text or the user's id. Read the whole row of each, and compare against those values.
  - Done differently (2026-11-30). The recording tests were added to the test classes that already build each failing request, instead of a new `ServiceErrorRecordingTests.cs` that would have copied their helpers:
    - tests 1 and 7: `PlanForecastFailureTests`, which also covers a location lookup failure;
    - tests 2 and 7: `LocationsEndpointTests`, plus a successful search recording nothing;
    - tests 3 and 4: `MapDataFallbackTests`;
    - test 5: `PlanSetupRateLimitTests`;
    - test 6: `ServiceErrorRetentionTests`, which has the interceptor.

    The shared helper `ServiceErrorRows.cs` reads the rows a test added: the rows with an id above the highest before the request.
  - **`ServiceErrorsEndpointTests`**: 4 tests. Each moves the shared clock to a time of its own years ahead, so no other test's rows are within its 30 days, then removes its rows and restores the clock.
  - **Fix made while testing**: `OnlyTheNewest500AreKept` (T009) now removes its 500 seeded rows when it finishes. Otherwise a full table pruned the rows that later tests record at an earlier test-clock time. In production the clock only moves forward, so this cannot happen there.
- [x] T018 [P] [US2] Create `frontend/src/stores/useServiceErrorsStore.ts`:
  - states `idle | loading | loaded | error`, with `total`, `errors` and `controller`;
  - `load()` aborts the previous request and uses `startTimeout` (10 s);
  - `reset()`;
  - handle 401 and 403 exactly as `useAdminAccountsStore` does (session ended → Log in with "Your session has expired. Log in again."; a suspended account → Account Suspended);
  - export `loadingErrorsMessage = "Loading recent errors…"` and `errorsLoadFailedMessage = formatErrorMessage("Recent errors could not be read.")`.

  Reset it in `tests/setup.ts`. Add `tests/useServiceErrorsStore.test.ts` covering loading, loaded, error, Retry, abort after 10 s, 401 and 403.
- [x] T019 [US2] Create `frontend/src/components/serviceErrorsSection.tsx`, a `<section aria-labelledby>` with an h2 "Recent errors":
  - **Status region**: always present, saying "Loading recent errors…" while loading.
  - **Error state**: the error message and **Retry**.
  - **Empty state**: "No service errors in the last 30 days."
  - **List**: a table `class="saved-plans service-list"` with the caption "Recent service errors" (visually hidden) and the columns Time, Service, Server and Problem. Each cell on phones has a `cell-label` ("Service: ", "Server: ", "Problem: "), and the time cell is the row header.
  - **More than 50**: "Showing the 50 most recent of {total} errors from the last 30 days."
  - The texts come from `serviceText.ts` and `formatErrorTime`.
- [x] T020 [US2] Create the page and its route:
  - **`frontend/src/pages/ServiceStatusPage.tsx`**: `usePageTitle("Service status")`, the h1 "Service status", and `ServiceErrorsSection`. It loads the errors on mount and resets on unmount.
  - **Route**: `admin/status` in `components/appRoutes.tsx`, inside `SignedInOnly` and `AdministratorOnly`, like `admin/users`.
  - Phase 4 adds the Services section above Recent errors.
- [x] T021 [US2] Create `frontend/src/tests/ServiceStatusPage.test.tsx`, with a `describe("Recent errors")`:
  - the heading and tab title;
  - the loading text announced;
  - a list with Lithuanian times ("Mon 30 Nov 2026 at 14:05" for `2026-11-30T12:05:00Z`), "Weather forecast (Open-Meteo)", "Map data" with "Main", and "Unexpected answer: status 503" or "No answer in time";
  - the "Showing the 50 most recent of 73…" line;
  - the empty text;
  - the error with Retry, which loads again.

  The tests route `GET /api/admin/service-status` to a never-answering promise until Phase 4.
- [x] T022 [US2] Run the full backend and frontend checks. All must pass.
  - Result (2026-11-30): all passing.
    - **Backend**: build with 0 warnings, **856 unit** (+14) and **545 integration** (+12) tests, format clean.
    - **Frontend**: lint and `format:check` clean, **104 files and 1568 tests** (+13), build clean.
    - **T018 note**: on 401 and 403 the store refreshes the current user, exactly as `useAdminAccountsStore` does, and the route guards then send the user on.

**Checkpoint**: Failures are recorded and listed. Stop for review.

---

## Phase 4: User Story 1 - See whether the external services work right now (Priority: P1)

**Goal**: The Services section checks every service live and shows "✓ Available" or "✗ Unavailable" with the response time or reason (spec FR-002 to FR-007).

**Independent Test**: With the fakes scripted to answer, `/admin/status` shows "Checking services…", then three rows "✓ Available" with times and "Checked at HH:MM". With the forecast scripted to fail, its row shows "✗ Unavailable" with the reason, and no error row is added.

### Backend for User Story 1

- [x] T023 [US1] Create `backend/src/SpekLaiku.Api/Services/ServiceStatusReport.cs`:
  - `enum CheckedService { Forecast, LocationSearch, MapDataMain, MapDataFallback }`;
  - `record ServiceCheck(CheckedService Service, bool Available, TimeSpan? ResponseTime, TimeSpan TimeLimit, FailureKind? Kind, int? StatusCode)`;
  - `record ServiceStatusReport(DateTimeOffset CheckedAt, IReadOnlyList<ServiceCheck> Services)`.
- [x] T024 [US1] Create `backend/src/SpekLaiku.Api/Services/ServiceStatusService.cs`, scoped, built from `(IForecastClient, IGeocodingClient, IMapPlacesClient, IOptions<MapDataOptions>, ForecastPeriod, TimeProvider)`:
  - **Constants**: `CheckLatitude = 54.6872`, `CheckLongitude = 25.2797`, `CheckSearchText = "Vilnius"`, `CheckTag = "amenity=townhall"`, `CheckRadiusKm = 1`.
  - **`CheckAsync(CancellationToken)`**: runs one check per service at the same time (`Task.WhenAll`), in the order of FR-002, with the map data servers from `options.Value.Servers()`:
    - **Forecast**: `GetAsync(point, today, today)`, where `today` is the first date of `forecastPeriod.GetCurrent()`.
    - **Location search**: `SearchAsync(CheckSearchText)`.
    - **Map data**: `FindAsync(server, server.Timeout, point, CheckRadiusKm, [CheckTag])`.
  - **Timing**: each check measures `clock.GetElapsedTime(start)`.
  - **Results**:
    - success → `Available`;
    - `ExternalServiceException` → unavailable with its `Kind` and `StatusCode`;
    - `OperationCanceledException` when the passed token is cancelled → unavailable `Timeout`.
  - **Time limits**: `OpenMeteoForecastClient.Timeout`, `OpenMeteoGeocodingClient.Timeout`, and `server.Timeout`.
  - **`CheckedAt`**: `clock.GetUtcNow()` at the end.
  - **Never records**: it never calls `IServiceErrorRecorder` and never uses the caching services (research section 5).
- [x] T025 [US1] Create `backend/src/SpekLaiku.Api/Services/ServiceCheckRunner.cs`, a singleton built from `(IServiceScopeFactory scopes)`:
  - **`Task<ServiceStatusReport> RunAsync(CancellationToken requestToken)`**: under a lock, reuse the running task or start a new one. A new task creates a scope, resolves `ServiceStatusService`, and runs `CheckAsync` with a `CancellationTokenSource` cancelled after `CheckDeadline = TimeSpan.FromSeconds(12)`; when it ends, it clears the running task.
  - **Shared check**: return `task.WaitAsync(requestToken)`, so a caller who leaves does not stop the shared check (research section 6).
  - **Registration**: register both services in `Program.cs`.
- [x] T026 [US1] Add the status endpoint:
  - **`DTOs/Responses/ServiceStatusResponse.cs`**: `DateTimeOffset CheckedAt`, `IReadOnlyList<ServiceCheckResponse> Services`.
  - **`ServiceCheckResponse.cs`**: `string Service`, `bool Available`, `int? ResponseTimeMs`, `int TimeoutSeconds`, `ServiceFailureResponse? Failure`, where `ServiceFailureResponse` is `(string Kind, int? StatusCode)`.
  - **Mappings**: add them to `ServiceStatusMappingProfile`, with service names `forecast`, `locationSearch`, `mapDataMain` and `mapDataFallback`, and the time in whole milliseconds and whole seconds.
  - **Endpoint**: `[HttpGet("service-status")]` on `AdminServiceStatusController`, which awaits `runner.RunAsync(cancellationToken)` and maps the report.
- [x] T027 [US1] Add the backend tests:
  - **Test clock and clients first** (analysis U1, U2):
    - **`FixedTimeProvider`**: in both `backend/tests/SpekLaiku.UnitTests/FixedTimeProvider.cs` and `backend/tests/SpekLaiku.IntegrationTests/FixedTimeProvider.cs`, override `GetTimestamp()` to return `UtcNow.UtcTicks` and `TimestampFrequency` to return `TimeSpan.TicksPerSecond`. Moving `UtcNow` then moves `GetElapsedTime`, so response times in tests are exact, not taken from the real stopwatch (constitution III). Run the existing unit and integration tests to confirm they still pass.
    - **Recording clients**: give `RecordingForecastClient` and `RecordingGeocodingClient` an `Action? OnCall` run at the start of each call, as `RecordingMapPlacesClient` has. They already have a settable `Failure`. Each check can then move the clock and fail on its own.
  - **Unit, `ServiceStatusServiceTests.cs`**, with the recording clients and a `FixedTimeProvider` that each client's `OnCall` advances:
    - all available, with their response times;
    - each failure kind and status code;
    - a cancelled token becomes `Timeout`;
    - the fallback check only with a fallback server;
    - the exact requests (point, today's date, "Vilnius", the tag and radius) and nothing else;
    - the order of the services;
    - the time limits.
  - **Unit, `ServiceCheckRunnerTests.cs`**:
    - two concurrent calls share one check (the client called once per service);
    - a call after the end starts a new check;
    - cancelling one caller's token does not cancel the other's result.
  - **Integration, `ServiceStatusEndpointTests.cs`**, as an Active Administrator with the fakes scripted at the check point:
    - 200 with three services in order, available, with `timeoutSeconds` 4, 5 and 6;
    - the forecast scripted to fail with `UnexpectedStatus` gives `available: false` and `failure.kind: "unexpectedStatus"`;
    - with `MapData:FallbackServer` set, four services;
    - no `ServiceErrors` row is added (rows at the test's clock time);
    - the answer body contains no `http` and no address.
  - **Check updates**: update `ServiceErrorMappingTests` for the new mappings.
- [x] T028 [P] [US1] Create `frontend/src/stores/useServiceStatusStore.ts`:
  - states `idle | checking | loaded | error`, with `report`, `controller`;
  - `check()` is ignored while `checking`, keeps the last report shown while checking, and uses `startTimeout(controller, serviceCheckTimeoutMs)`;
  - `reset()`;
  - handle 401 and 403 as in T018;
  - export `checkingMessage = "Checking services…"` and `statusReadFailedMessage = formatErrorMessage("Service status could not be read.")`.

  Reset it in `tests/setup.ts`. Add `tests/useServiceStatusStore.test.ts`, covering checking, loaded, error, a second `check()` ignored while checking, the 15 s abort, 401 and 403.
- [x] T029 [US1] Create `frontend/src/components/serviceStatusSection.tsx`, a `<section aria-labelledby>` with an h2 "Services":
  - **Status region**: says "Checking services…" while checking and "Services checked at HH:MM." after.
  - **Table**: `class="saved-plans service-list"`, captioned "External services", with the columns Service, Status, Response time and Problem. Each row shows:
    - the service name as the row header;
    - "✓ Available" or "✗ Unavailable" in words;
    - the response time ("0.4 s") or "–";
    - the reason, or "–".

    On phones each value has a `cell-label`.
  - **Below the table**: "Checked at HH:MM".
  - **Check again**: a `type="button"` button, disabled while checking.
  - **Error state**: the error message with **Retry**.
- [x] T030 [US1] In `ServiceStatusPage.tsx`, put `ServiceStatusSection` above `ServiceErrorsSection`, start the check on mount, and reset its store on unmount. Extend `tests/ServiceStatusPage.test.tsx` with a `describe("Services")`:
  - "Checking services…" announced;
  - three or four rows with ✓ or ✗ and words, the response time "0.4 s" and "Checked at 14:05";
  - each reason text;
  - Check again disabled while checking, then enabled with focus kept on it;
  - the server error with Retry;
  - a failing check does not hide Recent errors, and a failing error list does not hide Services.
- [x] T031 [US1] Run the full backend and frontend checks. All must pass.
  - Result (2026-12-01): all passing.
    - **Backend**: build with 0 warnings, **876 unit** (+20) and **550 integration** (+5) tests, format clean.
    - **Frontend**: lint and `format:check` clean, **105 files and 1582 tests** (+14), build clean.
    - **T029 note**: Check again uses `aria-disabled` instead of `disabled` while a check runs, so it keeps keyboard focus (User Story 5); clicking it then does nothing. The T030 test checks `aria-disabled` and focus.

**Checkpoint**: Both sections work. Stop for review.

---

## Phase 5: User Story 3 - Only an Active Administrator sees the service status (Priority: P1)

**Goal**: The navigation item for Active Administrators, and server-side refusal for everyone else (spec FR-013, FR-014).

**Independent Test**: Call both endpoints as each role; only the Active Administrator gets 200, and no check runs for the others.

- [x] T032 [US3] Create `backend/tests/SpekLaiku.IntegrationTests/ServiceStatusAuthorizationTests.cs`. For both `GET /api/admin/service-status` and `GET /api/admin/service-errors`:
  - a visitor gets 401 with an empty body;
  - an Active Registered User, a Suspended Registered User and a Suspended Administrator each get 403;
  - after each refusal, the fake clients' call counts are unchanged and no `ServiceErrors` row is added.

  This covers constitution III.
- [x] T033 [US3] In `frontend/src/components/topNavigation.tsx`, add `<NavLink to="/admin/status">Service status</NavLink>` for Active Administrators, before "Categories", and update the component comment. Update the tests:
  - **`tests/topNavigation.test.tsx`**: the order Home, Service status, Categories, Users, Log out for an Active Administrator; not shown to a visitor, a Registered User or a Suspended user.
  - **`tests/keyboard.test.tsx`**: the admin tab order at about line 318 gains "Service status" after "Home", and the "creates a category using only the keyboard" walk at about line 370 needs one more Tab (update its comment to "Skip link, Home, Service status, Categories, Users (feature 014), Log out").
  - **Search**: find any other test that lists the admin navigation (`grep -rn '"Categories"' frontend/src/tests`) and update it the same way, keeping every assertion.
- [x] T034 [US3] Add the route tests to `tests/ServiceStatusPage.test.tsx`, in a `describe("access")`:
  - a visitor on `/admin/status` goes to `/login` with "Log in to continue.", and comes back to `/admin/status` after logging in as an Administrator;
  - an Active Registered User sees Access Denied;
  - a Suspended user goes to `/account-suspended`;
  - none of them requests `/api/admin/service-status` or `/api/admin/service-errors`.
- [x] T035 [US3] Run the full checks. All must pass.
  - Result (2026-12-01): all passing.
    - **Backend**: build with 0 warnings, **876 unit** and **560 integration** (+10) tests, format clean.
    - **Frontend**: lint and `format:check` clean, **105 files and 1587 tests** (+5), build clean.
    - **T033 note**: the search found the admin navigation only in `topNavigation.test.tsx` and two tab orders in `keyboard.test.tsx` (Categories page and Users page); all three now include Service status. A Suspended Registered User row was added to the navigation test.

**Checkpoint**: Access is enforced and visible. Stop for review.

---

## Phase 6: User Story 4 - Land on Service status after logging in (Priority: P2)

- [x] T036 [US4] In `frontend/src/helpers/loginDestination.ts`:
  - after the Suspended check, return `safeReturnTo(returnTo) ?? (user.role === "Administrator" ? "/admin/status" : "/")`;
  - replace the "Feature 015 changes…" sentence of the comment with the rule (feature 015 FR-015).

  Update the tests:
  - **`tests/loginDestination.test.ts`**: an Administrator without a return address goes to `/admin/status`, and with a safe one to it; a Registered User is unchanged; a Suspended Administrator still goes to `/account-suspended`.
  - **`tests/LoginPage.test.tsx`**: an Administrator logging in lands on Service status.
  - **Other tests**: any test that expected Home after an Administrator logged in now expects `/admin/status`. Find them by running the suite, and change only the expected address.
- [x] T037 [US4] Run the full checks. All must pass.
  - Result (2026-12-01): all passing.
    - **Backend**: no backend file changed in Phase 6, so the T035 run stands (876 unit, 560 integration, format clean); it runs again in T041.
    - **Frontend**: lint and `format:check` clean, **105 files and 1589 tests** (+2), build clean.
    - **T036 note**: the full suite found no other test that expected Home after an Administrator logged in, so only `loginDestination.test.ts` and `LoginPage.test.tsx` changed.

**Checkpoint**: Administrators land on Service status. Stop for review.

---

## Phase 7: User Story 5 - Keyboard, screen reader and phone (Priority: P2)

- [x] T038 [US5] Add the styles and the accessibility tests:
  - **`frontend/src/styles.css`**: add only what the reused `saved-plans` card and table rules do not already give `.service-list`. Its buttons (Check again, Retry) are full width on phones and sized to their text from 40em, like `.accounts` buttons. No rule changes `.accounts` or `.saved-plan-list`.
  - **`tests/responsive.test.tsx`**: at 320 px (the CSS rules, as jsdom does no layout), the service and error rows are cards with visible labels, the buttons are full width and 44 × 44 px, and the status is shown in words.
  - **`tests/accessibility.test.tsx`**:
    - one h1;
    - each section labelled by its h2;
    - both tables captioned with row headers;
    - every status has ✓ or ✗ and a word;
    - the status regions announce the check and the loading without moving focus.
  - **`tests/keyboard.test.tsx`**: Tab reaches Check again and Retry, Enter runs them, and focus stays on Check again after the check.
- [x] T039 [US5] Run the full checks. All must pass.
  - Result (2026-12-01): all passing.
    - **Backend**: no backend file changed in Phase 7, so the T035 run stands; it runs again in T041.
    - **Frontend**: lint and `format:check` clean, **105 files and 1598 tests** (+9), build clean.
    - **T038 notes**: both sections got the class `service-section`, which holds the button rules. Check again, being `aria-disabled` rather than `disabled` while checking, gets the disabled look from `.service-section button[aria-disabled="true"]`. The shared answers are in `tests/serviceStatusFixtures.ts`, and `renderApp.tsx` now exports its `RouteHandler` type for it.

**Checkpoint**: All five user stories work. Stop for review.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [x] T040 [P] Update the documentation:
  - **`README.md`**:
    - **New "Service status" section** after "User accounts": the page, the four services and how they are checked (live, never stored), Recent errors (what is recorded, never user data, 30 days or 500, 50 shown), and that Administrators land there after login.
    - **"Run the application"**: add "Feature 015 adds `AddServiceErrors`, which creates the `ServiceErrors` table." to the migration list.
    - **"Log in and log out"**: the Administrator's after-login page.
  - **`docs/ux-design.md`**:
    - section 1: the Admin: Service Status row;
    - section 6: the Service Status states (Checking, Server error, Recent errors loading, empty and error);
    - section 7: navigation (the order, "Service status" before Categories) and the after-login row (already says Service status: check it);
    - section 8: the Admin: Service Status / Users row.
  - **`docs/architecture.md`**: the 015 row, and the `ServiceErrors` table if the document lists tables.

  Record the result here.
  - Result (2026-12-01): done.
    - **README**: a new "Service status" section after "User accounts"; `AddServiceErrors` in the migration list; the Administrator's after-login page in "Log in and log out".
    - **docs/ux-design.md**: section 1 row; section 6 states (Checking, Loaded, Server error, Recent errors loading, empty, more than 50, error, Forbidden); section 7 the Administrator order, and the Home row for Administrators corrected from "–" to "✓" (the navigation has always shown Home to them); the after-login row already said Service status; section 8 row.
    - **docs/architecture.md**: the 015 row (FR-040 for Administrators, the `ServiceErrors` table, dependency 017 for the fallback server). The document lists no tables, so none was added.
- [x] T041 Run the full checks one at a time in the foreground, and record the counts against T002.
  - Result (2026-12-01), after the T043 fixes: all passing.
    - **Backend**: build with 0 warnings; **878 unit** (T002: 829, +49) and **561 integration** (T002: 527, +34) tests; format clean.
    - **Frontend**: lint and `format:check` clean; **105 files and 1599 tests** (T002: 100 files and 1524 tests, +5 files and +75 tests); build clean.
    - Run once, after T043, instead of before and after it, because T042 and T043 changed no code until their fixes.
- [x] T042 Review `git diff main...HEAD` and record the result here:
  - **Files**: only the files of plan.md "Source Code", plus docs and specs.
  - **Migration**: one migration, `AddServiceErrors`, and no change to earlier migrations.
  - **Packages**: none added.
  - **Leftovers**: no debug code, `.only(`, `TODO` or commented-out code.
  - **Sizes**: each C# class under 200 lines, and each React file under about 200.
  - **Privacy**: no logger call in the new code passes a position, text, address or user id.
  - **Tests**: no existing test weakened.
  - Result (2026-12-01), against `main` with the uncommitted Phase 4 to 8 work included (91 files):
    - **Files**: the backend, frontend and test files of plan.md "Source Code", `README.md`, `docs/ux-design.md`, `docs/architecture.md` and `specs/015-service-status/`. Nothing else.
    - **Migration**: one, `20261130144104_AddServiceErrors` with its Designer file and the model snapshot. No earlier migration changed.
    - **Packages**: none added (no `.csproj` or `package.json` change).
    - **Leftovers**: none found (searched the added lines for `TODO`, `FIXME`, `.only(`, `console.log`, `debugger` and commented-out code).
    - **Sizes**: every new or changed C# class is under 200 lines (the largest is `Program.cs` at 177; the generated snapshot is excluded). Every React file is under 200 lines (`serviceStatusSection.tsx` 98).
    - **Privacy**: the only new log call is the recorder's "Service error could not be recorded: {ExceptionType}", which logs the exception type only.
    - **Tests**: the removed test lines are constructor calls given the new recorder, the admin navigation and tab orders that gained Service status, and the Administrator login destination split into its own test. No assertion was dropped.
- [x] T043 Run `/code-review` and `/security-review` (this feature stores data and adds admin endpoints). Record the tools, the important findings, the changes made, and the findings not applied with reasons. Apply the accepted fixes, each with a test where it changes behaviour, then run T041 again.
  - Result (2026-12-01):
    - **Tools**: `/code-review` (medium, against `main`, including the uncommitted work) and `/security-review`.
    - **Security review**: no findings. It checked the Active Administrator policy on both endpoints, the login destination (`safeReturnTo` unchanged), what is stored in `ServiceErrors` and logged (enums, status code, time and the exception type only), the API answers (no address or exception text) and the rendering (React text only).
    - **Code review**, 5 findings:
      1. **Applied**: when the main map data server failed, the request waited for the error to be saved before trying the fallback, using up the 9-second budget if the database is slow. 2. **Applied**: the same wait, with no limit, held back the user's error answer in forecast and location search. Fix for both: `ServiceErrorRecorder.TimeLimit` (2 seconds) cancels the insert and the retention deletes; a timeout is logged like any other recording failure. Test: `ServiceErrorRetentionTests.ASlowDatabase_IsGivenUpAfterTheTimeLimit` (an interceptor stalls the insert; recording returns within the limit, logs a warning and adds no row).
      3. **Applied**: an attempt cut short by the request deadline that then timed out was recorded as that server's failure. `MapPlacesSearchService` now does not record a timeout when the attempt got less than the server's own waiting time (the client still logs it). Tests: `ShortenedAttemptTimesOut_IsNotRecordedAgainstTheServer` and `ShortenedAttemptFailsOtherwise_IsRecorded`.
      4. **Applied**: after a failed Check again, the previous result was still shown beside the error. The store now drops the report on failure. Test: `useServiceStatusStore.test.ts` "drops the last report when Check again fails…".
      5. **Not applied**: "Services checked at HH:MM." in the status region and "Checked at HH:MM" below the table repeat the time. Both are what FR-005 and T029 ask for (announce, and show under the table); changing that is a spec decision for the owner.
- [x] T044 Walk through `specs/015-service-status/quickstart.md` with the app running locally (database migrated). Record each check as passed, failed or not done, with the reason.
  - Result (2026-12-01), API part, run with curl against the local API (migration `AddServiceErrors` applied, local map data copy running). Accounts: walkthrough-admin, walkthrough-b (Registered User) and walkthrough-suspended @example.com.
    - **Check 2 (Services)**: passed. With the copy as fallback: four services in order. Forecast 0.6 s and location search 0.5 s available; the public main server (overpass-api.de) "timeout" (it still does not answer, as on 2026-11-24); the fallback available in 1.5 s; time limits 4, 5, 6 and 6. Two checks sent at once got the same `checkedAt` (one check). With the copy stopped, the fallback showed `network` (No connection). The copy was started again.
    - **Check 3 (Recent errors)**: passed. The failures were forced with an unreachable HTTPS proxy (`HTTPS_PROXY`, and `NO_PROXY` for the geocoding host to fail only the forecast) instead of disconnecting the network.
      - The user's places request in Kaunas got places from the fallback, and one "mapData / main / timeout" error was recorded.
      - The user's location search got 503 "Location search is unavailable. Try again later." and was recorded.
      - The user's forecast request got 503 "The weather service is unavailable. No forecast is shown." and was recorded.
      - The list showed them newest first, with no user, place, text or dates. The checks that found failing services added no entry.
    - **Check 4 (Access)**: API part passed. Both endpoints answered 401 to a visitor, 403 to the Registered User and to the Suspended account, and 200 to the Administrator.
    - **Check 6 (Database)**: passed. The three rows hold only `Id`, `OccurredAtUtc`, `Service`, `Server` (only for map data), `Kind` and an empty `StatusCode`.
    - **Checks 1, 2 (page), 4 (page) and 5**: passed, checked by the user in the browser (2026-12-01): Service status after login and Categories after a return address, the Services rows and Check again, the navigation, Access Denied, Log in and Account Suspended, keyboard use and the 390 and 320 px layouts.
- [ ] T045 Capture screenshots for the Pull Request (constitution V): Service status with all available, with one unavailable, Recent errors with entries, and the page at 390 px. Keep them outside the repository.
- [x] T046 Prepare the Pull Request description: a link to the spec, a summary, the tests and checks (T041, T044), **the migration `AddServiceErrors`**, the screenshots (T045) and the AI review record (T043). The user opens and merges it.
  - Result (2026-12-01): written and given to the user in the conversation; the screenshots section is left for T045.

**Checkpoint**: Ready for the Pull Request on request.

---

## Dependencies & Execution Order

### Phase dependencies

- **Phase 1** → **Phase 2**. Phase 2 blocks every story.
- **Phase 3 (US2)** creates the controller and the page that Phase 4 extends.
- **Phase 4 (US1)** depends on Phase 3.
- **Phase 5 (US3)** tests both endpoints, so it depends on Phases 3 and 4.
- **Phase 6 (US4)** depends only on Phase 1 (`loginDestination`), but runs after Phase 5 so the destination exists in the navigation.
- **Phase 7 (US5)** depends on Phases 3 and 4.
- **Phase 8** depends on all of the above.

### User story dependencies

- **US2**: Phase 2.
- **US1**: Phase 2, plus the controller and page from US2.
- **US3**: US1 and US2 (the endpoints to refuse).
- **US4**: none beyond the page existing.
- **US5**: US1 and US2 (the content to style).

### Within each phase

- Backend before frontend within a story, so the frontend tests follow the contract.
- Production code before its tests where the tests need it to compile. The recording tests (T015) come after the services are changed.
- Each phase ends with the full checks, then a stop for review.

## Parallel Opportunities

- **Phase 2**: T008, T009 and T010 can run in parallel after T003 to T007 (backend unit tests, backend integration tests, frontend).
- **Phase 3**: T018 (frontend store) can run alongside T012 to T017 (backend).
- **Phase 4**: T028 (frontend store) can run alongside T023 to T027.
- **Phase 8**: T040 (docs) can run alongside T041.

### Parallel Example: Phase 3 (User Story 2)

```text
Backend:  T012 → T013 → T014 → T015 → T016 → T017
Frontend: T018 [P] → T019 → T020 → T021
Then:     T022
```

## Implementation Strategy

### MVP first

1. Phases 1 and 2.
2. Phase 3 (Recent errors): the page already gives FR-043 value on its own.
3. Phase 4 (Services): FR-030.
4. Stop for review.

### Incremental delivery

Then access (US3), the after-login destination (US4), keyboard and phone (US5), and polish. Each phase leaves the app working and the checks green.
