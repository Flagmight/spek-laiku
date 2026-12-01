# Tasks: Alternative Suggestions

**Input**: Design documents from `specs/013-alternatives/`

**Prerequisites**: plan.md ✓, spec.md ✓, research.md ✓, data-model.md ✓, contracts/plan-alternatives-api.md ✓, quickstart.md ✓

**Tests**: Required. Constitution III makes automated backend and frontend tests mandatory, including an authorization test for each protected operation. Each story phase includes its tests.

**Organization**:

- **Phase 1**: setup and baseline.
- **Phase 2**: the foundation:
  - the plan's row version and its migration;
  - the "removed" reason;
  - measuring trips again with places kept;
  - the move and remove snapshot changes;
  - the frontend types.

  After it the app behaves as before.
- **Phases 3 to 7**: one phase per user story:
  - **US1, See alternatives (P1)**: the check returns them and the page shows them, without buttons that change anything.
  - **US2, Accept (P1)**: the move endpoint and **Accept**.
  - **US3, Reject, keep, remove (P2)**: the remove endpoint, **Reject**, **Keep** and **Remove from schedule**.
  - **US4, Access (P1)**: its tests run against both finished endpoints, so it comes after US2 and US3.
  - **US5, Keyboard, screen reader and phone (P2)**.
- **Phase 8**: polish.

Each phase ends at a reviewable checkpoint. Stop after each phase for a diff review. Commit and push only on request.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on other incomplete tasks in this phase).
- **[Story]**: The user story the task belongs to ([US1] to [US5]).

## Shared test notes

- **Seeded plans**: integration tests insert plans with `SavedPlanSeed` (`backend/tests/SpekLaiku.IntegrationTests/SavedPlanSeed.cs`).
  - **Building them**: `InsertAsync`, `Outdoor(...)`, `Indoor(...)`, `Entry(...)`, `NewLocation()` and `CalmForecast(wind)`. Each test uses its own `NewLocation()`, so forecasts never mix.
  - **Reading them**: `CheckAsync(client, id)` sends the check; `SnapshotJsonAsync(id)` reads the stored snapshot for "unchanged" assertions.
  - **Time**: `ScheduleScenario.Now` is 2026-11-10 14:20 in Vilnius; `SavedPlanSeed.Today` and `PlanDate` match it.
- **Fakes**:
  - `factory.Forecast.Script(lat, lon, forecast)` and `ScriptFailure(lat, lon, kind)`;
  - `factory.Forecast.Calls` counts requests.
- **Unit snapshots**: build them as `PlanCheckRulesTests.cs` does, with its private `Snapshot(...)` and `Entry(...)` helpers. Move them to a shared test helper `PlanSnapshotBuilder.cs` if a second test class needs them, rather than copying them.
- **Accounts**: `factory.CreateSignedInClientAsync(role, status)` and `CreateSignedInClientWithUserAsync`, as in `PlanCheckAuthorizationTests.cs`.
- **Frontend**:
  - `routeFetch`, `jsonResponse`, `signedInUser()`, `renderApp(...)` and `renderAppWithLocation(...)` from `frontend/src/tests/renderApp.tsx`;
  - the saved plan fixtures in `savedPlansFixtures.ts`;
  - every new store is reset in `frontend/src/tests/setup.ts`.
- **Vitest cold start**: the first `npm test` of a session may fail with "Failed to start forks worker". Re-run it once.
- **Commit messages**: use `git commit -F <file>`.

---

## Phase 1: Setup

- [x] T001 Confirm the branch `013-alternatives` is based on the current `origin/main` (`2793cef`, PR #24):
  - run `git fetch`, `git log origin/main..HEAD` and `git log HEAD..origin/main`;
  - check `git status`, which should show only `specs/013-alternatives/` and `.specify/feature.json`.

  Record the result here.
  - Result (2026-12-01): the branch is one commit ahead of `origin/main` (`2793cef`, PR #24), the spec commit `69e9ca8` made at the user's request, and none behind. `git status` is clean.
- [x] T002 Run the baseline checks one at a time in the foreground and record the counts here for T040:
  - from the repository root: `dotnet build SpekLaiku.slnx`, `dotnet test SpekLaiku.slnx` and `dotnet format SpekLaiku.slnx --verify-no-changes`;
  - from `frontend/`: `npm run lint`, `npm run format:check`, `npm test` and `npm run build`.

  The expected numbers, from feature 015: 878 unit, 561 integration, 105 frontend files and 1599 tests.
  - Result (2026-12-01): all passing.
    - **Backend**: build with 0 warnings; **878 unit** and **561 integration** tests; format clean.
    - **Frontend**: lint and `format:check` clean; **105 files and 1599 tests**; build clean.

**Checkpoint**: The branch is current and all checks are green.

---

## Phase 2: Foundational (version, removed reason, schedule changes, types)

**Purpose**: The building blocks every story uses. After this phase nothing on the page changes.

- [x] T003 Add the plan's version (research section 4, data-model "SavedPlan"):
  - **`backend/src/SpekLaiku.Api/Entities/SavedPlan.cs`**: add `public uint Version { get; set; }`, with a comment that it is PostgreSQL's `xmin`, changed by every update.
  - **`backend/src/SpekLaiku.Api/Data/SavedPlanConfiguration.cs`**: add `builder.Property(plan => plan.Version).IsRowVersion();`, with the same comment as in `ActivityCategoryConfiguration.cs`.
- [x] T004 Add the migration from the repository root: `dotnet ef migrations add AddSavedPlanVersion --project .\backend\src\SpekLaiku.Api`.
  - Inspect the generated `Up`/`Down`. They should not create a real column (Npgsql treats `xmin` as a system column).
  - If they do add an `xmin` column, compare with `20261103124223_AddActivityCategories.cs` and record what was done and why.
  - Do not edit earlier migrations.
  - Result (2026-12-01): `20261201131323_AddSavedPlanVersion`. The generated `Up` calls `AddColumn<uint>("xmin", type: "xid", rowVersion: true)`, but `dotnet ef migrations script AddServiceErrors AddSavedPlanVersion` shows that Npgsql writes no column SQL for it: the script only inserts the history row. So the migration adds no real column. The three generated files were converted to LF line endings (repository `.gitattributes`); their content is unchanged.
- [x] T005 Add the reason `Removed` (data-model "UnscheduledReason"):
  - **`backend/src/SpekLaiku.Api/Services/UnscheduledReason.cs`**: add `Removed` last.
  - **`backend/src/SpekLaiku.Api/Mapping/PlanScheduleMappingProfile.cs`**: map the reason with a `switch` (`NoPlace` → `"noPlace"`, `NoSuitableTime` → `"noSuitableTime"`, `Removed` → `"removed"`) instead of the two-way conditional.
  - **Frontend, `frontend/src/types/planSchedule.ts`**: the unscheduled reason type gains `"removed"`.
  - **Frontend, `frontend/src/helpers/scheduleText.ts`**: the reason text gives "Removed from the schedule".
  - **Check the frontend**: search for other places that switch on the reason (`grep -rn "noSuitableTime" frontend/src`) and handle `"removed"` there.
- [x] T006 Add `Remeasure` to `backend/src/SpekLaiku.Api/Services/TravelDistanceRules.cs` (research section 5):
  - **Signature**: `public static (IReadOnlyList<ScheduledActivity> Scheduled, TravelSummary Summary) Remeasure(IReadOnlyList<ScheduledActivity> scheduled, int maxDistanceKm)`.
  - **Behaviour**: per date in start-time order, the first entry gets `Travel = null`; each later one gets `TravelLeg(previous.Place.Name, distance, distance > maxDistanceKm)`, with the distance from the existing private `DistanceKm`. Places are never changed. `TripsOverLimit` is recounted.
  - **Result order**: dates ascending, then start time.
  - **Size**: keep the class under 200 lines.
- [x] T007 Create `backend/src/SpekLaiku.Api/Services/PlanScheduleChanges.cs`, a static class (data-model "PlanScheduleChanges"):
  - **`Move(PlanSnapshot snapshot, int index, DateOnly date, TimeOnly start, WeatherSnapshot weather)`**: returns a new snapshot. The entry at `index` gets the new `Date`, `StartTime`, `EndTime = start.AddHours((double)activity.DurationHours)` and `Weather`, keeping `Place`, `CategoryId`, `ActivityName` and `ActivityIndex`. Every other entry is unchanged. Then `Remeasure` with `snapshot.Schedule.Travel.MaxDistanceKm`. `Unscheduled`, `Setup` and `Activities` are kept.
  - **`Remove(PlanSnapshot snapshot, int index)`**: takes the entry out and appends `new UnscheduledActivity(entry.ActivityName, UnscheduledReason.Removed)`, then calls `Remeasure`.
  - **The entry's activity**: found as `PlanCheckRules.ActivityOf` finds it. Make that method `internal` and reuse it; do not copy it.
- [x] T008 [P] Add the unit tests in `backend/tests/SpekLaiku.UnitTests/`:
  - **`TravelDistanceRulesTests.cs`** (`Remeasure`):
    - places kept;
    - the first entry of a date has no trip;
    - 0.1 km rounding and `OverLimit` at, just over and under the limit;
    - `TripsOverLimit` recounted;
    - an entry sorted between two others changes the next one's trip;
    - a date that was not touched gets the trips it had.
  - **`PlanScheduleChangesTests.cs`** (new):
    - Move: the new date, time, end from a 1.5 h duration and weather; the place, index and category kept; the other entries' weather unchanged; sorted; trips measured again on both dates.
    - Remove: the entry leaves `Scheduled`, `Removed` is appended last, and the next entry's trip is measured again.
    - `Setup` and `Activities` are the same instances.
  - **`PlanSnapshotJsonTests.cs`**: `Removed` round-trips by name; JSON without it still reads.
  - **`PlanScheduleMappingTests.cs`**: the three reason strings.
- [x] T009 [P] Frontend foundation in `frontend/src/types/planCheck.ts`:
  - `PlanCheck.version: number`;
  - `PlanCheckEntry.alternatives: PlanAlternative[]`, with `PlanAlternative = { date: string; startTime: string; endTime: string; weather: WeatherSnapshot }`.

  Update the fixtures and tests that build a `PlanCheck` (`grep -rln "forecastUpdatedAt" frontend/src/tests`) to include `version` and `alternatives: []`, keeping every assertion. Update `scheduleText.test.ts` for "Removed from the schedule".
- [x] T010 Run the backend build and tests, `dotnet format --verify-no-changes`, and the frontend lint, `format:check`, tests and build. All must pass. Record the counts here.
  - Result (2026-12-01): all passing.
    - **Backend**: build with 0 warnings, **894 unit** (+16) and **561 integration** tests, format clean.
    - **Frontend**: lint and `format:check` clean, **105 files and 1602 tests** (+3), build clean.
    - **Notes**: `PlanCheckRules.ActivityOf` is now `internal` and reused by `PlanScheduleChanges`. The unit test helpers of `PlanCheckRulesTests` moved to `PlanSnapshotBuilder.cs`; the tests are unchanged. The shared snapshot of `PlanSnapshotJsonTests` gained a removed activity, so `SavedPlanMappingTests` now also checks the three reason names.

**Checkpoint**: The version exists, snapshots can be changed and measured again, and nothing visible has changed. Stop for review.

---

## Phase 3: User Story 1 - See alternatives for each activity with a problem (Priority: P1)

**Goal**: The check returns up to 3 alternatives per activity with problems, and the plan's version. The schedule entry shows them below its "✗ Problem" reasons (spec FR-002 to FR-007).

**Independent Test**: Seed a plan whose Kayaking breaks its wind limit at 10:00 while 14:00 fits. The check lists 14:00 first with its weather, and lists no slot that breaks a rule.

### Backend for User Story 1

- [x] T011 [US1] Create `backend/src/SpekLaiku.Api/Services/PlanAlternative.cs`, `public sealed record PlanAlternative(DateOnly Date, TimeOnly StartTime, TimeOnly EndTime, WeatherSnapshot Weather)`.
- [x] T012 [US1] Create `backend/src/SpekLaiku.Api/Services/PlanAlternativeRules.cs`, a static class (research sections 2 and 3, data-model "PlanAlternative"):
  - **`Find(PlanSnapshot snapshot, int index, IReadOnlyList<PlanningDay> days, IReadOnlyList<PlanCheckEntry> current, DateTimeOffset now)`** returns `IReadOnlyList<PlanAlternative>`:
    - **Nothing to offer**: returns `[]` when the entry has started, has no activity (`ActivityOf` is null) or has no problems in `current`.
    - **Candidates**: for each day in `days` and each hour in `day.Hours`, the slot `[hour.Start, hour.Start + DurationHours)`. Skip it when it is the entry's own date and start, or when its end is after the end of the day's last planning hour.
    - **Kept**: a candidate is kept when `Fits` holds.
    - **Order and count**: same date first, ordered by `|start − original start|`, earlier first on a tie; then the other dates in date order by start time. Take 3.
    - **Weather**: `ScheduledWeather.At(weatherIndependent, start, day)`.
  - **`Fits(PlanSnapshot snapshot, int index, DateOnly date, TimeOnly start, IReadOnlyList<PlanningDay> days, IReadOnlyList<PlanCheckEntry> current, DateTimeOffset now)`** returns `bool`:
    - Build `PlanScheduleChanges.Move(...)` and run `PlanCheckRules.Check(moved, days, now)`.
    - True only when the moved entry is not past and has no problems, and every other not-past entry's set of `PlanRule` values is a subset of its set in `current`, matched by date, start time and activity name. The moved entry is found by its new date and start.
    - False when the date is not in `days` or the slot does not fit inside the day's planning hours.
  - **Size**: keep the class under 200 lines; split helpers out if needed.
- [x] T013 [US1] Extend the check:
  - **`Services/PlanCheck.cs`**: add `uint Version`.
  - **`Services/PlanCheckEntry.cs`**: add `IReadOnlyList<PlanAlternative> Alternatives`. Past entries and the all-past path get `[]`.
  - **`Services/PlanCheckService.cs`**:
    - **Days for every plan date**: build the planning days for **every** plan date in `Setup.Dates` that the forecast covers (today or later), not only the dates with an upcoming entry (research section 3, analysis I1). Move this day-building into one shared method, for example `PlanCheckDays.Build(snapshot, received, now, options)` in `Services/`, so T021 reuses it.
    - **Alternatives and version**: after `PlanCheckRules.Check`, fill each entry's alternatives with `PlanAlternativeRules.Find(snapshot, i, days, entries, now)`, and set `Version = plan.Version`. `SavedPlanService.GetAsync` must return the version. Confirm it is read with `AsNoTracking`, which still reads `xmin`.
    - **Empty plan**: when `snapshot.Schedule.Scheduled` is empty, return the new empty answer (`Empty = true`, no forecast, no entries) before asking the weather service (research section 10). The mapping gives `status: "empty"`.
  - **`DTOs/Responses/PlanCheckResponse.cs`**: add `Version`.
  - **`DTOs/Responses/PlanCheckEntryResponse.cs`**: add `Alternatives`.
  - **New `DTOs/Responses/PlanAlternativeResponse.cs`**: `(string Date, string StartTime, string EndTime, WeatherSnapshotResponse Weather)`, formatted as the entry fields are.
  - **`Mapping/PlanCheckMappingProfile.cs`**: map the new fields, formatting only.
- [x] T014 [US1] Add the backend tests:
  - **Unit, `PlanAlternativeRulesTests.cs`** (new), covering every bullet of plan.md "PlanAlternativeRulesTests":
    - only slots meeting the limits;
    - daylight;
    - no overlap, including with a past entry;
    - no slot that makes this or the next activity's trip too long;
    - a slot that clears an overlap is offered;
    - a 1.5 h duration;
    - nothing after 22:00;
    - started hours and uncovered dates skipped;
    - the original slot skipped;
    - the order and at most 3;
    - `[]` without activity or without problems;
    - `Fits` true for a valid slot outside the first 3 and false for each kind of invalid slot.
  - **Unit, `PlanCheckMappingTests.cs`**: `version`, `alternatives` and the `"empty"` status in the contract shape, with `HH:mm` and `yyyy-MM-dd`; the AutoMapper configuration is valid.
  - **Integration, `PlanAlternativesEndpointTests.cs`** (new), check part:
    - **Alternatives returned**: a seeded plan with a wind problem at 10:00 and a calm forecast from 13:00 returns alternatives in the contract order, each with its weather.
    - **Empty lists**: entries without problems and past entries have `[]`.
    - **Version**: `version` is a number and changes after a Rename (`PUT /api/plans/{id}/name`).
    - **Empty plan dates**: an alternative on a plan date with no scheduled activity is offered, and the problems of the other entries are unchanged by building the extra days.
    - **Empty plan**: a seeded plan with no scheduled activity answers `status: "empty"`, `entries: []`, `forecastUpdatedAt: null`, and `factory.Forecast.Calls` is unchanged.
    - **No change**: `PlanCheckUnchangedTests` still passes.

### Frontend for User Story 1

- [x] T015 [P] [US1] Create `frontend/src/helpers/alternativeText.ts`:
  - `alternativeTimeText(alternative)` → "Sat 21 Nov, 14:00–16:00", reusing the date helpers the schedule uses;
  - the button names `acceptName(activityName, alternative)` → "Accept Kayaking, Sat 21 Nov 14:00–16:00" and `rejectName(...)`;
  - `keepName(activityName)` and `removeName(activityName)`.

  Add `tests/alternativeText.test.ts`.
- [x] T016 [US1] Create `frontend/src/components/entryAlternatives.tsx` (spec FR-002, FR-006, FR-007, FR-020):
  - **Group**: a `role="group"` labelled "Alternatives for <activity>", with a visible "Alternatives" heading text.
  - **Table**: `class="saved-plans alternative-list"`, captioned visually hidden "Alternatives for <activity>", with the columns "Date and time", "Weather" and "Actions". Each row has the date and time as its row header, the weather as `scheduleWeatherText`, and an empty actions cell for now (filled in US2 and US3). On phones each value has a `cell-label`.
  - **No alternative**: "No alternative found for this activity. Keep it or remove it." (the buttons come in US3).
  - **Size**: keep it under about 150 lines.
- [x] T017 [US1] In `frontend/src/components/scheduledDaySection.tsx`, render `<EntryAlternatives>` below the "✗ Problem" list when the entry has problems and is not past. Pass the activity name and `check.alternatives`. Update the component comment.
- [x] T018 [US1] Add the frontend tests in `frontend/src/tests/planAlternatives.test.tsx` (new), with a check answer that has alternatives:
  - the group under the entry's problems, with each date and time and its weather;
  - "No alternative found for this activity. Keep it or remove it." when the list is empty;
  - nothing for past entries, entries without problems, a failed check or an all-past plan.
- [x] T019 [US1] Run the full checks. All must pass. Record the counts here.
  - Result (2026-12-01): all passing.
    - **Backend**: build with 0 warnings, **905 unit** (+11) and **566 integration** (+5) tests, format clean.
    - **Frontend**: lint and `format:check` clean, **107 files and 1609 tests** (+7), build clean.
    - **Notes**:
      - The day-building moved into `Services/PlanCheckDays.cs` (every covered plan date, plus the entries' own dates).
      - The empty answer is built in `PlanCheckService` and mapped to `"empty"`. The page does not show it until T031; a saved plan cannot have zero scheduled activities before Remove exists.
      - The "Weekend in Kaunas" plan of `PlanDetailsPage.test.tsx` moved to `savedPlansFixtures.ts` as `weekendPlan`, so the new tests reuse it.
      - `PlanCheckEndpointTests.Body_MatchesTheContract` now lists `version` and `alternatives`.

**Checkpoint**: Alternatives are found and shown. Nothing can change the plan yet. Stop for review.

---

## Phase 4: User Story 2 - Accept an alternative (Priority: P1)

**Goal**: **Accept** saves the move at once, re-validated on the server, and the plan is checked again (spec FR-008 to FR-010, FR-014 to FR-018).

**Independent Test**: Accept an alternative and check that the saved plan, opened again, shows the activity at the new time with no problem, and every other entry unchanged.

### Backend for User Story 2

- [x] T020 [US2] Create the request and result types:
  - **`backend/src/SpekLaiku.Api/DTOs/Requests/MovePlanEntryRequest.cs`**: `(uint? Version, DateOnly? Date, TimeOnly? StartTime)`, all required (`[Required]`), so a missing one is a 400 with `errors.version`, `errors.date` or `errors.startTime`.
  - **`backend/src/SpekLaiku.Api/Services/PlanScheduleChangeResult.cs`**: outcomes `Changed(SavedPlan)`, `NotFound`, `Forbidden`, `PlanChanged`, `NoLongerFits` and `InvalidIndex`, in the style of `SavedPlanChange`.
- [x] T021 [US2] Create `backend/src/SpekLaiku.Api/Services/PlanScheduleChangeService.cs` with `MoveAsync(string ownerId, Guid id, int entryIndex, uint version, DateOnly date, TimeOnly start, CancellationToken)`, following the order in contract "Server checks":
  1. **Owner**: `SavedPlanOwnership.FindOwnedAsync` (tracked). A refusal becomes `NotFound` or `Forbidden`.
  2. **Version**: `plan.Version != version` → `PlanChanged`.
  3. **Index**: out of range → `InvalidIndex`.
  4. **Started**: `PlanCheckRules.HasStarted(entry, now)` → `NoLongerFits`.
  5. **Forecast**: `WeatherForecastService.GetAsync(snapshot.Setup.Location, ...)`. A failure is not caught: `ApiExceptionHandler` answers 503 and the service error is recorded.
  6. **Fits**: build the planning days with the shared method from T013, for every covered plan date, then run `PlanCheckRules.Check` for `current`, then `PlanAlternativeRules.Fits` → `NoLongerFits` if false.
  7. **Save**: apply `PlanScheduleChanges.Move` with `ScheduledWeather.At` at the new start and set `SavedAtUtc` from `TimeProvider`. `LocationName` and `Dates` are unchanged. Catch `DbUpdateConcurrencyException` → `PlanChanged`.

  Register it as scoped in `Program.cs`. Keep the class under 200 lines.
- [x] T022 [US2] Create `backend/src/SpekLaiku.Api/Controllers/PlanScheduleChangesController.cs`:
  - **Route and access**: `[Route("api/plans/{id:guid}/schedule/{entryIndex:int:min(0)}")]`, the `ActiveRegisteredUser` policy, `[EnableRateLimiting(RateLimitPolicies.PlanSetup)]`.
  - **Action `POST move`**: calls `MoveAsync` and maps the result:
    - `Changed` → 200 `SavedPlanResponse`;
    - `NotFound` → 404 with the same body as `PlansController`'s `PlanNotFound` (share it, do not copy it);
    - `Forbidden` → `Forbid()`;
    - `PlanChanged` and `NoLongerFits` → 409 problem with the `code` extension and the contract's `detail` texts;
    - `InvalidIndex` → 400 validation problem with `errors.entryIndex`.
  - **Attributes**: the `ProducesResponseType` attributes, as `PlansController` has them.
- [x] T023 [US2] Add the backend integration tests:
  - **`PlanAlternativesEndpointTests.cs`**, move part:
    - a move saves the new date, time, end, weather and trips;
    - `savedAt` is now and the plan is listed first;
    - the other entries' weather is unchanged in `SnapshotJsonAsync`;
    - the next check shows no problem for the moved entry and returns a new `version`;
    - a valid slot that was not among the first 3 is accepted.
  - **`PlanScheduleChangeConflictTests.cs`** (new):
    - an old version gives 409 `planChanged`, and so does a Rename after the check;
    - a slot that breaks a limit gives 409 `noLongerFits`, and so does an entry that has started (move `factory.Clock` past its start);
    - an index out of range, a missing field or a malformed date gives 400;
    - the weather failure gives 503 `"service": "forecast"` and one recorded forecast error;
    - the 31st request in a minute gives 429.

    After each refusal, `SnapshotJsonAsync` and `savedAt` are unchanged.
  - **Unit**: if `PlanScheduleChangeService` has logic beyond orchestration, test it with the recording fakes. Otherwise the integration tests cover it.

### Frontend for User Story 2

- [x] T024 [P] [US2] Create `frontend/src/api/planScheduleChangesApi.ts` with `movePlanEntry(planId, entryIndex, { version, date, startTime }, signal)`, returning an answer union:
  - `changed` (the plan);
  - `planChanged`, `noLongerFits`;
  - `weatherUnavailable`, `tooManyRequests`;
  - `notFound`, `unauthorized`, `forbidden`, `serverError`.

  Read the 409 `code`. Follow `planCheckApi.ts`. Add `tests/planScheduleChangesApi.test.ts`.
- [x] T025 [US2] Create `frontend/src/stores/usePlanAlternativesStore.ts` (data-model "usePlanAlternativesStore"):
  - **State**: `status`, `lastRequest`, `rejected` and `focusTarget`, with `move(planId, entryIndex, alternative, activityName)`, `retry()` and `reset()`.
  - **One change at a time**: a second change while `applying` does nothing.
  - **On `changed`**: put the plan into `useSavedPlanStore` (add a setter there if none exists), set `focusTarget` to the new date and start, set `status: "applied"`, and call `usePlanCheckStore.getState().check(planId)`.
  - **On `planChanged`**: reload the plan with `useSavedPlanStore`'s load action, then check again.
  - **On `noLongerFits`**: check again.
  - **On 401 and 403**: refresh the current user, as `usePlanCheckStore` does.
  - **Rejections**: `rejected` is cleared whenever a new check starts. Subscribe in the store, or clear it from the page when the check status turns to `checking`; choose the simplest and comment it.
  - **Reset**: reset it in `tests/setup.ts`.
- [x] T026 [US2] Wire Accept and the messages:
  - **`entryAlternatives.tsx`**: an **Accept** button per row, named by `acceptName`, marked `aria-disabled` while applying (not `disabled`, so focus stays). It calls `move`.
  - **`planCheckSection.tsx`**: show the change outcome:
    - "Applying changes…" in the status region;
    - "✓ Success: Changes applied." announced;
    - "This alternative no longer fits the forecast. Choose another.";
    - "This plan was changed since it was checked. It is checked again now.";
    - "Error: The forecast could not be updated. Your saved plan is unchanged." with **Retry**;
    - "Error: Too many requests. Wait a minute and try again." with **Retry**;
    - "Error: Changes could not be applied. Try again." with **Retry**.
  - **`PlanDetailsPage.tsx`**:
    - Reset the store on unmount.
    - After the plan has reloaded and the check finished, move focus to the entry matching `focusTarget`, using `scheduledEntryId`, then clear it.
  - **Size**: keep each file under about 200 lines. If `planCheckSection.tsx` grows past it, move the change messages to a `changeOutcome.tsx` component.
- [x] T027 [US2] Add the frontend tests:
  - **`usePlanAlternativesStore.test.ts`**:
    - applying, then applied, with the plan replaced and a new check;
    - `planChanged` reloads and checks again; `noLongerFits` checks again;
    - 503, 429 and 500 with Retry repeating the same request;
    - a second move while applying is ignored;
    - 401 and 403 refresh the user.
  - **`planAlternatives.test.tsx`**:
    - Accept shows "Applying changes…", then "✓ Success: Changes applied.";
    - the entry is at its new time and focused;
    - the new check is requested;
    - each conflict and error message, with Retry where the contract has one.
- [x] T028 [US2] Run the full checks. All must pass. Record the counts here.
  - Result (2026-12-01): all passing.
    - **Backend**: build with 0 warnings, **905 unit** and **584 integration** (+18) tests, format clean.
    - **Frontend**: lint (no warnings) and `format:check` clean, **109 files and 1637 tests** (+28), build clean.
    - **Notes**:
      - **Start time**: `MovePlanEntryRequest.StartTime` is a string parsed as `HH:mm` in the service, because no request carried a `TimeOnly` yet. A missing field gets its own message under `errors.version`, `errors.date` or `errors.startTime`. The owner is checked before these fields, so another user's plan answers 403 even with a broken body; malformed JSON is refused by model binding with 400.
      - **Saved time**: comes from `ForecastPeriod` (the clock every planning rule uses), so the service needs no separate `TimeProvider`.
      - **Shared bodies**: the 404 and 409 bodies are shared in `Errors/SavedPlanProblems.cs`; `PlansController` uses the same 404.
      - **One status line**: the change status ("Applying changes…", "✓ Success: Changes applied.") is announced in the "Plan check" region's existing status line, before the check's own message, so the region keeps a single status line. The refusals and errors are in `changeOutcome.tsx`; the texts are in `helpers/alternativeText.ts`.
      - **Rejections**: are cleared by a subscription to `usePlanCheckStore` whenever a check starts.

**Checkpoint**: A user can fix a problem with one Accept. Stop for review.

---

## Phase 5: User Story 3 - Reject an alternative, keep or remove the activity (Priority: P2)

**Goal**: **Reject** hides an alternative on the page; **Keep** changes nothing; **Remove from schedule** saves the activity as unscheduled with "Removed from the schedule" (spec FR-011 to FR-013).

**Independent Test**: Reject one of two alternatives and only the other remains. Remove an activity without alternatives, and the saved plan lists it as unscheduled with "Removed from the schedule".

- [x] T029 [US3] Backend remove:
  - **`backend/src/SpekLaiku.Api/DTOs/Requests/RemovePlanEntryRequest.cs`**: `(uint? Version)`, required.
  - **`PlanScheduleChangeService.RemoveAsync(ownerId, id, entryIndex, version, ct)`**: steps 1 to 4 of `MoveAsync` (share them), then `PlanScheduleChanges.Remove`, `SavedAtUtc` = now, and save with the same concurrency handling. It never calls the weather service.
  - **`PlanScheduleChangesController`**: `POST remove`, with the same result mapping.
- [x] T030 [US3] Backend tests:
  - **`PlanAlternativesEndpointTests.cs`**, remove part:
    - the entry leaves the schedule;
    - `schedule.unscheduled` ends with `{ activityName, reason: "removed" }`;
    - the next entry's trip is measured again;
    - `savedAt` is now;
    - `factory.Forecast.Calls` is unchanged (no forecast request);
    - it works while the forecast is scripted to fail.
  - **`PlanScheduleChangeConflictTests.cs`**: remove with an old version gives 409 `planChanged`, a started entry gives 409 `noLongerFits`, an index out of range gives 400, and the 31st request in a minute gives 429 (analysis C1); the plan is unchanged.
- [x] T031 [US3] Frontend:
  - **`planScheduleChangesApi.ts`**: add `removePlanEntry(planId, entryIndex, { version }, signal)`.
  - **Store**: add `remove(planId, entryIndex, activityName)`, which on success sets `focusTarget: "unscheduled"`, and `reject(key)`.
  - **`entryAlternatives.tsx`**:
    - a **Reject** button per row, which hides the row and moves focus to the next row's Accept, or else to the group;
    - when every row is rejected, "No other alternative. Keep it or remove it.";
    - **Keep**, which changes nothing and moves focus to the entry's problems;
    - **Remove from schedule**, which calls `remove`;
    - all buttons named with `alternativeText` and marked `aria-disabled` while applying.
  - **Focus after removal**: in `PlanDetailsPage.tsx` (or the schedule view), focus the unscheduled activities heading, giving it `tabIndex={-1}` and an id if it has none.
  - **Empty plan** (spec FR-014, research section 10): add `"empty"` to the check status type and the `usePlanCheckStore` states. `planCheckSection.tsx` shows "No activities are scheduled. Nothing to check." for it, and the plan page offers no **Recalculate** for it, as for an all-past plan.
- [x] T032 [US3] Frontend tests:
  - **`planAlternatives.test.tsx`**:
    - Reject hides one row and the saved plan request is not sent;
    - rejecting all shows "No other alternative…";
    - Keep sends nothing;
    - Remove shows "Removed from the schedule" in the unscheduled list, "✓ Success: Changes applied." and focus on the unscheduled heading;
    - a new check (Recalculate) shows the rejected rows again.
  - **`usePlanAlternativesStore.test.ts`**: remove success and errors; `rejected` is cleared by a new check.
  - **`planAlternatives.test.tsx`**: removing the last scheduled activity shows "No activities are scheduled. Nothing to check." and no **Recalculate**. **`usePlanCheckStore.test.ts`**: the `"empty"` answer.
  - **`planScheduleChangesApi.test.ts`**: the remove request.
- [x] T033 [US3] Run the full checks. All must pass. Record the counts here.
  - Result (2026-12-01): all passing.
    - **Backend**: build with 0 warnings, **905 unit** and **590 integration** (+6) tests, format clean.
    - **Frontend**: lint and `format:check` clean, **109 files and 1647 tests** (+10), build clean.
    - **Notes**:
      - **Keep** changes nothing and moves focus to the entry, which still shows "✗ Problem".
      - **After Reject**: focus moves to the next row's Accept, or to the group (focusable with `tabIndex=-1`) when none is left.
      - **Unscheduled heading**: "Could not be scheduled" now has an id and `tabIndex=-1` for the focus after a removal. The "No suitable time found for any activity" message is not shown when every unscheduled activity was removed by the user.
      - **Store size**: the move/remove request type and its sender moved into `api/planScheduleChangesApi.ts`, keeping the store under 200 lines.
      - **Empty plan**: the `"empty"` status is in the check types, the store, `savedPlanView.tsx`, `planCheckSection.tsx` ("No activities are scheduled. Nothing to check.") and `planDetailsActions.tsx` (no Recalculate).

**Checkpoint**: Every action of FR-048 works. Stop for review.

---

## Phase 6: User Story 4 - Only the owner gets and applies alternatives (Priority: P1)

**Goal**: Server-side refusal for everyone but the owner, with nothing changed and no forecast request (spec FR-001, User Story 4).

- [x] T034 [US4] Create `backend/tests/SpekLaiku.IntegrationTests/PlanScheduleChangesAuthorizationTests.cs`. For both move and remove:
  - a visitor gets 401 with an empty body;
  - an Administrator, a Suspended Registered User and another Active Registered User each get 403, with no plan data in the body;
  - an unknown plan id gets 404 with "This plan no longer exists.";
  - after each refusal, the stored snapshot and `savedAt` are unchanged and `factory.Forecast.Calls` is unchanged.

  Also check that the existing `PlanCheckAuthorizationTests` still cover the check, which now returns alternatives. Add one assertion that a 403 body has no `alternatives` or `version`. This covers constitution III.
- [x] T035 [US4] Run the full checks. All must pass. Record the counts here.
  - Result (2026-12-01): all passing.
    - **Backend**: build with 0 warnings, **905 unit** and **602 integration** (+12) tests, format clean.
    - **Frontend**: no frontend file changed in Phase 6, so the T033 run stands (109 files, 1647 tests); it runs again in T040.
    - **T034 note**: both actions are covered for the owner (200), a visitor (401, empty body), an Administrator, a Suspended user and another Registered User (403 with no plan data) and an unknown plan (404). After every refusal the stored version, saved time and snapshot are unchanged and the weather service was not called. `PlanCheckAuthorizationTests` now also checks that a refused check has no `alternatives` or `version`.

**Checkpoint**: Access is enforced and tested. Stop for review.

---

## Phase 7: User Story 5 - Keyboard, screen reader and phone (Priority: P2)

- [x] T036 [US5] Add the styles and the accessibility tests:
  - **`frontend/src/styles.css`**:
    - add only what the reused `saved-plans` card and table rules do not already give `.alternative-list`;
    - the alternative buttons (Accept, Reject, Keep, Remove from schedule) are full width on phones and sized to their text from 40em, like `.service-section`;
    - `button[aria-disabled="true"]` inside the alternatives looks disabled;
    - no rule changes `.saved-plan-list`, `.accounts` or `.service-list`.
  - **`tests/responsive.test.tsx`**: at 320 px (the CSS rules), each alternative is a card with visible labels, and the buttons are full width and 44 × 44 px.
  - **`tests/accessibility.test.tsx`**:
    - the alternatives are a group labelled "Alternatives for <activity>";
    - the table is captioned, with row headers;
    - every button name contains its activity, and the alternative's date and time where there is one;
    - "Applying changes…" and "✓ Success: Changes applied." are announced without moving focus;
    - after a change, focus is on the moved entry.
  - **`tests/keyboard.test.tsx`**: Tab reaches Accept, Reject, Keep and Remove from schedule; Enter and Space run them; focus lands where FR-019 says.
  - **Notes (2026-12-01)**:
    - The button rule is `.entry-alternatives .alternative-actions button`. With only `.entry-alternatives button`, the more specific `.saved-plans td button` margin (`4px 4px 0 0`) won, and a full-width Accept or Reject was 4 px wider than its card on phones. The responsive test checks the side margins are 0.
    - The alternatives fixtures (`morning`, `sunday`, `windyCycling`, the moved and removed plans and `alternativesRoutes`) moved to `frontend/src/tests/planAlternativesFixtures.ts`, shared by `planAlternatives.test.tsx` and the three test files above. The fake move answers with Cycling moved to the requested date and start time, so focus can find the moved entry for any alternative.
- [x] T037 [US5] Run the full checks. All must pass. Record the counts here.
  - Result (2026-12-01): all passing.
    - **Frontend**: lint clean, `format:check` clean, **109 files, 1657 tests** (+10), build OK.
    - **Backend**: no backend file changed in Phase 7, so the T035 run stands (905 unit, 602 integration); it runs again in T040.

**Checkpoint**: All five user stories work. Stop for review.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [x] T038 [P] Update the documentation:
  - **`README.md`**:
    - in the saved plans and plan check section, describe the alternatives (new times only, up to 3, Accept saves at once, Reject, Keep and Remove from schedule, "Removed from the schedule");
    - in "Run the application", add "Feature 013 adds `AddSavedPlanVersion`, which records the plan's row version (no new column)." to the migration list (adjust if T004 found otherwise).
  - **`docs/ux-design.md`** (spec FR-021):
    - **Section 6, Plan Problems and Alternatives**: alternatives shown, applying, applied ("✓ Success: Changes applied." already listed), no longer fits, plan changed, no other alternative, removed.
    - **Section 8**: the Plan Problems and Alternatives row (a table per activity on desktop, cards with full-width buttons on phones).
  - **`docs/architecture.md`**: the 013 row (new times only, owner only, the version).

  Record the result here.
  - Result (2026-12-01): done.
    - **README**: an **Alternatives** item under **Plan check** in "Saved plans" (new times only, up to 3, Accept saves at once, Reject, Keep, Remove from schedule, "Removed from the schedule", the empty plan). `AddSavedPlanVersion` is in both migration lists, with no new column as T004 found. The 013 quickstart is in the release checks.
    - **`docs/ux-design.md`**:
      - section 6 has the states: alternatives shown, no alternative or no other alternative, applying, no longer fits, plan changed, removed, success and server error;
      - section 8 has the Plan Problems and Alternatives row;
      - also updated so the document stays true: the screen inventory (section 1) and the "fix a plan" journey (section 2) no longer promise replacement activities, and the accessibility table (section 9) describes the labelled group and button names instead of radio groups.
    - **`docs/architecture.md`**: the 013 row (owner only, new times only, saved at once, the `xmin` version).
- [x] T039 Confirm the spec and plan match what was built. If anything changed during implementation, update `spec.md` or `research.md` (constitution VI) and record it here.
  - Result (2026-12-01): the spec and the contract match what was built; no spec change. The changes recorded in the phase notes are now in `research.md` section 11, and the files added during implementation are in the `plan.md` "Source Code" tree. None of them changes behaviour, the contract or the data model.
- [x] T040 Run the full checks one at a time in the foreground, and record the counts against T002.
  - Result (2026-12-01): all passing.
    - **Backend**: build with 0 warnings; **905 unit** (+27 over T002) and **602 integration** (+41) tests; format clean.
    - **Frontend**: lint and `format:check` clean; **109 files** (+4) and **1657 tests** (+58); build clean.
- [x] T041 Review `git diff main` (with uncommitted work included) and record the result here:
  - **Files**: only the files of plan.md "Source Code", plus docs and specs.
  - **Migration**: one, `AddSavedPlanVersion`; no change to earlier migrations.
  - **Packages**: none added.
  - **Leftovers**: no debug code, `.only(`, `TODO` or commented-out code.
  - **Sizes**: each C# class under 200 lines; each React file under about 200.
  - **Privacy**: no new log call passes a position, plan data or user id.
  - **Tests**: no existing test weakened.
  - Result (2026-12-01): passed.
    - **Files**: the plan.md "Source Code" files (with the additions of research section 11), 29 test files, the README, `docs/` and `specs/013-alternatives/`.
    - **Migration**: only `20261201131323_AddSavedPlanVersion` (+ Designer) and the model snapshot; no earlier migration changed.
    - **Packages**: no `.csproj` or `package.json` change.
    - **Leftovers**: no `console.log`, `.only(`, `TODO`, `debugger` or commented-out code in the added lines.
    - **Sizes**: every changed C# file is under 180 lines; the largest React files are `usePlanAlternativesStore.ts` (190) and `PlanDetailsPage.tsx` (181).
    - **Privacy**: no log call added.
    - **Tests**: the only removed assertions are four key or name lists, each replaced by a stricter one that adds `version`, `alternatives` or the unscheduled reasons.
    - **After T042**: the key lists of the plan answers and summaries gain `version`, and the list test counts 6 fields instead of 5; `TheCopy_HasTheOriginalsContentExceptItsIdNameAndVersion` (renamed) also leaves out `version`, which differs between a plan and its copy. No assertion was dropped.
- [x] T042 Run `/code-review` and `/security-review` (this feature changes stored plans through new endpoints). Record the tools, the important findings, the changes made, and the findings not applied with reasons. Apply the accepted fixes, each with a test where it changes behaviour, then run T040 again.
  - Result (2026-12-01): both run on the whole branch against `main`.
    - **`/security-review`**: no findings. It checked the owner check order, the version check, the entry index bounds, the request's date and time, injection, the response bodies, logs and the page. Its two non-security notes were the same as code review findings 2 and 3.
    - **`/code-review`**: 8 findings, all confirmed in the code and all applied. The user chose the option for findings 2, 4 and 6.
      1. **Saved time precision** (important): the move or remove answer had the saved time in 100 ns ticks, but PostgreSQL keeps microseconds, so the next check looked like a newer plan. The page loaded and checked twice and lost the focus. Fixed by cutting the saved time to whole microseconds. Test: `Move_AnswersWithTheSavedTimeAndVersionTheNextCheckReads`, with a clock at 100 ns.
      2. **Rename, Save changes and Delete during a change** (important): the version now guards every update and delete, so these feature 011 actions answered 404 after a clash. New `Services/SavedPlanSaving.cs` reloads and applies the change again, up to 3 times, so the last change wins as before; only a deleted plan answers 404. Tests: `SavedPlanSavingTests` (changed in between, deleted with a change in between, deleted in between).
      3. **A quote in an activity name** (important): Reject found the next button with a CSS selector built from the name, which throws for `"`. It now compares the label as text. Test: Reject with `Kids "Fun" Park`; it fails with the old code.
      4. **Rename on the plan page** (important): the next Accept was refused as `planChanged`. The plan answers and summaries now carry `version`, and the page's check takes the renamed version while the saved time is still the checked one. Tests: `TheVersionARenameAnswers_AllowsTheNextMove`, the `usePlanCheckStore renamed` tests and the rename store test.
      5. **Old outcome stays shown** (nit): "✓ Success: Changes applied." came before every later check message. Recalculate now clears the last change's outcome. Test: Accept, then Recalculate.
      6. **Removing a started activity** (nit): it showed the move message. It now answers 409 `started` with "This activity has already started. It cannot be removed." (spec FR-013, contract and ux-design section 6 updated). Tests: `Remove_OfAnEntryThatHasStarted_IsRefused` and the page test.
      7. **Focus after a failed check** (nit): focus was lost after an Accept whose check failed. It now goes to the "Plan check" heading. Test added.
      8. **Duplicate keys** (nit): the same activity twice under "Could not be scheduled" gave a React key clash. It is now keyed by position. Test: no "same key" warning; it fails with the old code.
    - **Not applied**: none.
    - **T040 again**: all passing. Backend: build with 0 warnings, **905 unit** and **607 integration** (+5) tests, format clean. Frontend: lint and `format:check` clean, **109 files and 1665 tests** (+8), build clean. The largest files are `usePlanAlternativesStore.ts` (200 lines), `PlanDetailsPage.tsx` (187) and `PlanScheduleChangeService.cs` (186).
- [x] T043 Walk through `specs/013-alternatives/quickstart.md` with the app running locally (migration applied). Record each check as passed, failed or not done, with the reason. In check 2, note how long Accept takes from the click to "✓ Success: Changes applied." (spec SC-002, under 5 seconds; analysis C2).
  - Result (2026-12-01): passed. The API parts were run with curl, and the page parts by the user, who reported that all of them work.
    - **Setup**:
      - `dotnet ef database update` applied `20261201131323_AddSavedPlanVersion`; `SavedPlans` has no new column.
      - The API ran with the local map data copy.
      - As `walkthrough-b@example.com`, the plan "Alternatives test" (Kaunas, 3–4 Dec: Cycling 09:00–16:00, Museum 06:00–22:00 on 4 Dec) was generated and saved through the API, and duplicated as "No alternative test".
      - A saved plan never has problems right after saving, because generation picks hours that fit. So the limits were tightened in the local database: Cycling's rain limit to 0.5 mm/h in "Alternatives test" (10:00 has 1.1 mm/h), and its minimum temperature to 10 °C in the copy (every hour fails).
      - `walkthrough-c@example.com` was registered as the second Registered User.
    - **1. Alternatives shown**: passed (API and page).
      - The check gives the rain problem at 10:00 and three alternatives on 3 Dec: 11:00–13:00 (0.5 mm/h), 12:00–14:00 and 13:00–15:00 (0 mm/h). That is the same date, nearest to 09:00 first; 09:00 fails and earlier hours are before sunrise.
      - The copy gives no alternative.
    - **2. Accept**: passed (page). The entry moved and was saved with a microsecond saved time (`19:19:07.237312`), as the code review fix intends. The user reported under 5 seconds from the click to "✓ Success: Changes applied." (SC-002).
    - **3. Plan changed in a second tab**: passed (page).
    - **4. Reject, keep, remove**: passed (page). In the copy Museum is on another date, so there was no trip to update.
    - **5. Weather service down**: passed (API), with `HTTPS_PROXY=http://127.0.0.1:9` and `NO_PROXY=geocoding-api.open-meteo.com`.
      - The check and a move answer 503 `"service": "forecast"`, and the plan's version and saved time are unchanged.
      - A remove answers 200 and lists Cycling as `removed`.
      - Both failures are in the recent service errors without user data.
      - The page message was not walked: the automated tests cover it.
    - **6. Access**: passed (API).
      - Move and remove give 401 with an empty body for a visitor, and 403 with no plan data for `walkthrough-c` and the Administrator.
      - A slot that breaks the limit (09:00) gives 409 `noLongerFits`, and an old version gives 409 `planChanged`.
      - The plan was unchanged after each refusal.
    - **7. Keyboard and phone**: passed (page).
    - **Left in the local database**: the account `walkthrough-c@example.com`, the plans "Alternatives test" (Cycling removed in check 5) and "No alternative test", and two more ServiceErrors rows.
- [ ] T044 Capture screenshots for the Pull Request (constitution V), and keep them outside the repository:
  - an entry with alternatives;
  - after Accept;
  - "No alternative found…" with Keep and Remove;
  - the page at 390 px.
- [x] T045 Prepare the Pull Request description: a link to the spec, a summary, the tests and checks (T040, T043), **the migration `AddSavedPlanVersion`**, the screenshots (T044) and the AI review record (T042). The user opens and merges it.
  - Result (2026-12-01): prepared and given to the user in the session, with a place for the T044 screenshots. It also covers the quickstart correction: a plan has no problems right after saving, so the walkthrough tightened the saved limits in the local database, and the quickstart now says how.

**Checkpoint**: Ready for the Pull Request on request.

---

## Dependencies & Execution Order

### Phase dependencies

- **Phase 1** → **Phase 2**. Phase 2 blocks every story.
- **Phase 3 (US1)** depends on Phase 2: it uses `PlanScheduleChanges` and the frontend types.
- **Phase 4 (US2)** depends on Phase 3: the version and the alternatives come from the check, and `Fits` comes from `PlanAlternativeRules`.
- **Phase 5 (US3)** depends on Phase 4: the controller, the service and the store exist.
- **Phase 6 (US4)** tests both endpoints, so it depends on Phases 4 and 5.
- **Phase 7 (US5)** depends on Phases 3 to 5 (the content to style).
- **Phase 8** depends on all of the above.

### User story dependencies

- **US1**: Phase 2.
- **US2**: US1.
- **US3**: US2 (the shared controller, service and store), plus US1 for the "No alternative" text.
- **US4**: US2 and US3.
- **US5**: US1 to US3.

### Within each phase

- Backend before frontend within a story, so the frontend tests follow the contract.
- Production code before the tests that need it to compile.
- Each phase ends with the full checks, then a stop for review.

## Parallel Opportunities

- **Phase 2**: T008 (backend tests) and T009 (frontend) can run in parallel after T003 to T007.
- **Phase 3**: T015 (frontend helper) can run alongside T011 to T014.
- **Phase 4**: T024 (frontend API) can run alongside T020 to T023.
- **Phase 8**: T038 (docs) can run alongside T040.

### Parallel Example: Phase 4 (User Story 2)

```text
Backend:  T020 → T021 → T022 → T023
Frontend: T024 [P] → T025 → T026 → T027
Then:     T028
```

## Implementation Strategy

### MVP first

1. Phases 1 and 2.
2. Phase 3 (see alternatives): the user already learns how to fix a problem.
3. Phase 4 (Accept): FR-048 in its main form.
4. Stop for review.

### Incremental delivery

Then reject, keep and remove (US3), access tests (US4), keyboard and phone (US5), and polish. Each phase leaves the app working and the checks green.
