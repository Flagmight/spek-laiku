# Implementation Plan: 013-alternatives

**Branch**: `013-alternatives` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/013-alternatives/spec.md`

## Summary

For every upcoming scheduled activity of a saved plan that the feature 012 check finds problems with, the check also returns up to 3 alternative times. Each one is the same activity at its saved place, for its own duration, on a plan date and whole hour that fits all of feature 012's rules, and it breaks no other activity's rule. The owner can:
- **Accept** one, which saves it at once;
- **Reject** one, which hides it on the page only;
- when none fits, **Keep** the activity or **Remove** it from the schedule.

**Technical approach** (research sections 1 to 8):
- **Finding alternatives**: `PlanAlternativeRules` tries every start hour of the check's planning days. For each, it moves the entry in a copy of the snapshot (`PlanScheduleChanges`) and runs the existing `PlanCheckRules` on the copy, so an alternative is exactly what the next check accepts.
- **Spotting changes made elsewhere**: the saved plan gets a row version (`xmin`, migration `AddSavedPlanVersion`). The check returns it, and the two new endpoints (`POST /api/plans/{id}/schedule/{entryIndex}/move` and `.../remove`) refuse with `409 planChanged` when it differs.
- **Move**: fetches the forecast through the existing cache and re-validates the slot.
- **Remove**: needs no forecast.
- **Trips**: measured again with the places kept (`TravelDistanceRules.Remeasure`).
- **Planning days**: the check builds them for every plan date the forecast covers, so an activity can move to a date with nothing scheduled yet.
- **Empty plan**: a plan with no scheduled activity left gets a new check status, `"empty"` (research sections 3 and 10, from the consistency analysis).
- **Frontend**: a new `usePlanAlternativesStore` and `entryAlternatives.tsx`, shown in the schedule entry below its problems. Outcome messages appear in the existing "Plan check" region, and the plan is checked again after every change.

## Technical Context

**Language/Version**: C# on .NET 10 (ASP.NET Core Web API); TypeScript with React 19, built with Vite. Unchanged.

**Primary Dependencies**: Existing only (research section 9).
- **Backend**: EF Core 10 with Npgsql, ASP.NET Core Identity, AutoMapper, `TimeProvider`, `IMemoryCache`, the built-in rate limiter.
- **Frontend**: React, React Router, Zustand.
- **Tests**: xUnit, `Microsoft.AspNetCore.Mvc.Testing` with Testcontainers PostgreSQL (`PostgreSqlApiFactory`), `FakeForecastClient`, `FixedTimeProvider`, `SavedPlanSeed`; Vitest and React Testing Library.

**No new NuGet or npm package.**

**Storage**: PostgreSQL.
- **Migration `AddSavedPlanVersion`**: records `SavedPlan.Version` as a row version on `xmin`. It is expected to create no column; implementation confirms this from the generated migration (research section 4).
- **Snapshot JSON**: `UnscheduledReason.Removed` is new, stored by name. Existing plans stay readable.
- **Not stored**: alternatives are never stored.

**Testing**:

- **Backend unit tests** (`backend/tests/SpekLaiku.UnitTests/`):
  - **`PlanAlternativeRulesTests`** (new):
    - **What is offered**: only slots where every hour meets the limits; daylight required and not required; no overlap with another entry, a past one included; a trip over the limit not offered.
    - **Other activities**: a slot that would make the next activity's trip too long is not offered. A slot that removes the moved entry's overlap with another, and so clears the other's overlap too, is offered.
    - **Duration and hours**: the slot is the activity's own duration, 1.5 h included; nothing ends after 22:00.
    - **Times and dates**: hours that have started today are skipped; dates the forecast does not cover are skipped; the original slot is skipped.
    - **Order and count**: same date nearest first, earlier on a tie, then dates in order; at most 3.
    - **Nothing offered**: no alternatives for an entry without its activity.
    - **`Fits`**: true for a valid slot outside the first 3, false for any invalid one.
  - **`PlanScheduleChangesTests`** (new):
    - Move gives the new date, start, end and weather, keeps the place, index and category, sorts the list, leaves the other entries' weather alone, and measures the trips again on the old and new dates.
    - Remove appends `Removed` and measures the next entry's trip again.
    - Setup and activities are never changed.
  - **`TravelDistanceRulesTests`** (changed): `Remeasure` keeps places; the first entry of a date has no trip; rounding and `OverLimit` as feature 009; `TripsOverLimit` is recounted; dates that were not changed get the same trips as before.
  - **`PlanCheckServiceTests`** or the existing check tests (changed): entries with problems get alternatives; past entries and entries without problems get `[]`; the check carries the version.
  - **`PlanCheckMappingTests`** (changed): `version` and `alternatives` in the contract shape, with `HH:mm` and `yyyy-MM-dd`.
  - **`SavedPlanMappingTests`** or `PlanScheduleMappingTests` (changed): `Removed` gives `"removed"`.
  - **`PlanSnapshotJsonTests`** (changed): `Removed` round-trips; older JSON is read unchanged.
- **Backend integration tests** (`backend/tests/SpekLaiku.IntegrationTests/`). These use real PostgreSQL, a fixed clock, a scripted `FakeForecastClient`, and plans seeded with `SavedPlanSeed`:
  - **`PlanAlternativesEndpointTests`** (new):
    - The check returns alternatives and the version.
    - A move saves: the new time, weather and trips, `savedAt` now, the plan first on My plans, the other entries' weather unchanged.
    - The next check shows no problem for the moved entry.
    - A remove saves with `"removed"` and needs no forecast (the fake forecast client is not called).
  - **`PlanScheduleChangeConflictTests`** (new):
    - An old version gives `409 planChanged`, and so does a Rename in between.
    - A slot that breaks a limit gives `409 noLongerFits`, and so does an entry that has started.
    - An index out of range or a malformed body gives 400.
    - A weather failure gives 503 `forecast` and records a service error.
    - The request limit gives 429.
    - After each refusal the stored plan is byte-for-byte unchanged.
  - **`PlanScheduleChangesAuthorizationTests`** (new): for move and remove, a Visitor gets 401; an Administrator, a Suspended user and another Registered User get 403 with no plan data; an unknown id gets 404. Nothing is changed and no forecast is requested (constitution III).
  - **`PlanCheckUnchangedTests`** (existing): still passes. The check itself changes nothing.
  - **`DatabaseSchemaTests`** (changed, if it lists columns): no new column on `SavedPlans`.
- **Frontend tests** (`frontend/src/tests/`):
  - **`usePlanAlternativesStore.test.ts`** (new): applying; success puts the plan and re-checks; `planChanged` reloads and re-checks; `noLongerFits` re-checks; 503, 429 and 500 states with Retry; one change at a time; reject keys cleared by a new check; 401 and 403 refresh the user.
  - **`planScheduleChangesApi.test.ts`** (new): the paths, bodies and answer kinds.
  - **`PlanDetailsPage.test.tsx`** (changed) or a new `planAlternatives.test.tsx`:
    - The "Alternatives" group under the entry's problems, with date, time and weather.
    - Accept, and the success announcement with focus on the moved entry.
    - Reject, then "No other alternative. Keep it or remove it.".
    - "No alternative found…", **Keep** and **Remove from schedule** with "Removed from the schedule" in the unscheduled list.
    - The conflict and error messages with Retry.
    - No alternatives for past entries or a failed check.
  - **`accessibility.test.tsx`**, **`responsive.test.tsx`**, **`keyboard.test.tsx`** (changed): a labelled group, button names with activity and time, announcements without moving focus, cards and full-width 44 px buttons at 320 px, Tab and Enter.

**Target Platform**: Linux or Windows server for the API, evergreen browsers for the page. Unchanged.

**Project Type**: Web application (ASP.NET Core API in `backend/`, React SPA in `frontend/`).

**Performance Goals**: The check with alternatives answers within the spec's 5 seconds when the weather service answers normally (SC-002). The search is at most 112 trials per entry, each in memory (research section 3).

**Constraints**:
- Every C# class under 200 lines; React files under about 200.
- No map data request (clarification).
- The browser decides no rule; the server re-validates every move.

**Scale/Scope**: Plans have 1 to 7 dates and a handful of activities; a few users.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design (below).*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. SOLID, DRY, KISS, YAGNI | ✓ | Alternatives are judged by the existing `PlanCheckRules` (research section 3), the weather by `ScheduledWeather.At`, and trips with feature 009's rounding in `TravelDistanceRules`. No stored alternatives, no swaps, no new places (clarifications). |
| I. 200-line limit | ✓ | New classes each have one job: `PlanAlternativeRules`, `PlanScheduleChanges`, `PlanScheduleChangeService` and `PlanScheduleChangesController`. `PlansController` (153 lines) is not grown. `scheduledDaySection.tsx` gets one child component, `entryAlternatives.tsx`. |
| I. Naming | ✓ | Each class and file names its responsibility and follows the React naming rules. |
| II. Thin controllers | ✓ | Each action calls one service method and maps its outcome to 200, 400, 403, 404 or 409. |
| II. Business rules in services | ✓ | What fits, the order, the version check, trips and weather are all decided on the server. The page only words the answer and keeps rejections as display state. |
| II. DbContext directly | ✓ | `PlanScheduleChangeService` uses `ApplicationDbContext` through `SavedPlanOwnership`, as feature 011 does. |
| II. External calls through clients | ✓ | Only the forecast, through `WeatherForecastService` and `IForecastClient`. |
| II. DTOs and AutoMapper | ✓ | New request records `MovePlanEntryRequest` and `RemovePlanEntryRequest`, and the new response record `PlanAlternativeResponse`. The mapping only formats. |
| II. Migrations | ✓ | `AddSavedPlanVersion` in this branch. No merged migration is touched. |
| III. Tests, deterministic, fakes | ✓ | `FixedTimeProvider`, a scripted `FakeForecastClient` and seeded plans. No live service. |
| III. Authorization test per protected operation | ✓ | `PlanScheduleChangesAuthorizationTests` covers both endpoints, including another user's plan. The check's own tests stay. |
| III. Screen states | ✓ | Loading/applying, success, empty ("No alternative found…"), validation (the server's 400 is a server error for the page, because the page sends no free input), conflicts, and the service and server errors are all tested. |
| IV. Server-side authorization and validation | ✓ | Owner first, then version, index, started, and the full re-validation of the slot. The browser's date and time are never trusted. |
| IV. Central errors, no details leaked | ✓ | 503 and 500 come from `ApiExceptionHandler`; 409 bodies carry only a code and the user text. |
| IV. Logging | ✓ | No new log of positions, plans or users. Weather failures are recorded as service errors without user data (feature 015). |
| IV. OWASP | ✓ | Access control with tests; no raw SQL; lost updates prevented by the row version; cross-site requests handled as for the other plan POSTs of features 010 and 011 (same sign-in cookie settings). |
| V. Version control | ✓ | Branch `013-alternatives` from `main` after PR #24. |
| VI. Documentation | ✓ | README (saved plans section and the migration list) and `docs/ux-design.md` (spec FR-021). The spec was aligned during planning (FR-006, research section 6). |
| VII. AI-assisted development | ✓ | Spec, clarification and plan are done before implementation. |
| VIII. Simplicity, no new dependency | ✓ | No package, table, job or stored result. Two endpoints. |
| External data constraint | ✓ | A failed forecast shows the error; no alternative is shown without the latest forecast. |
| Accessibility constraint | ✓ | Labelled groups; buttons named after activity and time; announcements; focus after a change; "✗" with words. |

**Gate result**: PASS. Complexity Tracking is empty.

**Post-design re-check**: PASS. Recorded trade-offs, not violations:
1. **Remove**: does not require the entry to have a problem. Only the owner can remove one of their own upcoming entries, and the page offers it only for problems (research section 7).
2. **Any valid slot**: a move is accepted for any valid slot, not only the three shown, because the server re-validates it completely (research section 7).
3. **Duration**: an accepted alternative lasts exactly the activity's duration, while feature 008 gives a whole suitable period (research section 2).

## Project Structure

### Documentation (this feature)

```text
specs/013-alternatives/
├── spec.md
├── plan.md              # this file
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── plan-alternatives-api.md
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code

```text
backend/src/SpekLaiku.Api/
├── Controllers/
│   ├── PlanScheduleChangesController.cs      # new: move, remove
│   └── PlansController.cs                    # shared 404 body (research 11)
├── DTOs/Requests/
│   ├── MovePlanEntryRequest.cs               # new
│   └── RemovePlanEntryRequest.cs             # new
├── DTOs/Responses/
│   ├── PlanAlternativeResponse.cs            # new
│   ├── SavedPlanResponse.cs, SavedPlanSummaryResponse.cs # + Version (research 11)
│   ├── PlanCheckResponse.cs                  # + Version
│   └── PlanCheckEntryResponse.cs             # + Alternatives
├── Entities/SavedPlan.cs                     # + Version
├── Errors/SavedPlanProblems.cs               # new: shared 404 and 409 bodies (research 11)
├── Data/SavedPlanConfiguration.cs            # Version.IsRowVersion()
├── Mapping/
│   ├── PlanCheckMappingProfile.cs            # version, alternatives
│   └── PlanScheduleMappingProfile.cs         # "removed"
├── Migrations/<timestamp>_AddSavedPlanVersion.cs (+ Designer, snapshot)
├── Program.cs                                # register PlanScheduleChangeService
└── Services/
    ├── PlanAlternative.cs                    # new record
    ├── PlanAlternativeRules.cs               # new: Find, Fits
    ├── PlanScheduleChanges.cs                # new: Move, Remove
    ├── PlanScheduleChangeService.cs          # new: MoveAsync, RemoveAsync
    ├── PlanScheduleChangeResult.cs           # new outcome record
    ├── PlanCheck.cs, PlanCheckEntry.cs       # + Version, + Alternatives
    ├── PlanCheckService.cs                   # adds the alternatives and version
    ├── PlanCheckDays.cs                      # new: every plan date's day (research 11)
    ├── PlanCheckRules.cs                     # ActivityOf internal (research 11)
    ├── SavedPlanSaving.cs                    # new: Rename, Save changes, Delete after a version clash (research 11)
    ├── SavedPlanEditService.cs, SavedPlanChangeService.cs # use SavedPlanSaving
    ├── SavedPlanSummary.cs, SavedPlanService.cs # + Version in the list
    ├── TravelDistanceRules.cs                # + Remeasure
    └── UnscheduledReason.cs                  # + Removed

backend/tests/SpekLaiku.UnitTests/            # see Testing
backend/tests/SpekLaiku.IntegrationTests/     # see Testing

frontend/src/
├── api/planScheduleChangesApi.ts             # new
├── stores/usePlanAlternativesStore.ts        # new (reset in tests/setup.ts)
├── components/
│   ├── entryAlternatives.tsx                 # new
│   ├── scheduledDaySection.tsx               # renders entryAlternatives
│   ├── planCheckSection.tsx                  # change status, "empty"
│   ├── changeOutcome.tsx                     # new: refusal and error messages (research 11)
│   ├── planDetailsActions.tsx                # no Recalculate for "empty"
│   ├── savedPlanView.tsx                     # "empty"
│   └── scheduleView.tsx                      # focusable unscheduled heading
├── helpers/scheduleText.ts                   # "Removed from the schedule"
├── helpers/alternativeText.ts                # new: date-time and button names
├── helpers/planProblemText.ts                # "No activities are scheduled. Nothing to check."
├── stores/usePlanCheckStore.ts               # "empty"
├── stores/useSavedPlanStore.ts               # replace: shows the changed plan
├── stores/useRenamePlanStore.ts              # hands the renamed version to the check
├── pages/PlanDetailsPage.tsx                 # reset the store; focus after a change
├── types/planCheck.ts, types/planSchedule.ts # version, alternatives, "removed"
├── types/savedPlan.ts                        # + version
└── styles.css                                # alternatives table and cards
```

**Structure Decision**: The existing web application layout. Backend rules live in static rule classes next to `PlanCheckRules`, with one service for the two writes. On the frontend, one store and one component, placed under the schedule entry.

## Complexity Tracking

No violations.
