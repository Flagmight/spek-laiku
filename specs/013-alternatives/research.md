# Research: Alternative Suggestions (013)

Decisions taken while planning, each with its reason and the options set aside. Section numbers are referred to from the plan, the contract and the spec.

## 1. Alternatives come with the plan check

- **Decision**: The feature 012 check (`GET /api/plans/{id}/check`) also returns the alternatives of each checked entry that has problems, and the plan's version (section 4). No separate request gets alternatives.
- **Rationale**:
  - The check already has everything the alternatives need: the saved plan, the latest planning days and every entry's problems.
  - It needs one forecast request, not two, and the alternatives can never belong to a different forecast than the problems shown next to them.
  - The spec shows alternatives as soon as the check result is shown (User Story 1).
  - Finding them is cheap (section 3).
- **Alternatives considered**:
  - A separate `GET .../alternatives` per entry, loaded when the user opens it. That means a second forecast request and a second loading state per entry, and no gain at this size.

## 2. An alternative is a slot of the activity's own duration

- **Decision**: An alternative starts on a whole planning hour and lasts exactly the activity's saved `DurationHours` (`EndTime = StartTime + DurationHours`). A duration of 1.5 h gives 14:00–15:30, and the 15:00 hour must then fit too, because `PlanWeatherRules` checks every hour the slot touches. The slot must end by the last planning hour's end (22:00, `ForecastOptions.LastHour`).
- **Rationale**:
  - Spec FR-002 ("keeping its duration").
  - A slot of the activity's own length blocks as little of the date as possible, so it breaks fewer other activities.
  - Feature 008's scheduler gives an activity its whole suitable period (`PlanScheduler`: "the assigned slot is the full suitable period"). Copying that here would make each alternative one long block, with at most one or two per date.
- **Alternatives considered**: whole suitable periods, as the scheduler uses. Set aside for the reasons above.

## 3. Finding the alternatives

- **Decision**: A new static class `PlanAlternativeRules` (next to `PlanCheckRules`) finds them for one entry:
  1. **Candidates**: every start hour of every planning day of the plan's own dates (`Setup.Dates`) that the forecast covers, with only the hours that have not started, as `PlanningDays` builds them, where the slot fits before 22:00. The entry's own date and start are skipped.
     - **Which days are built**: feature 012's `PlanCheckService` builds planning days only for dates that still have an upcoming scheduled activity. The check now builds them for **every** covered plan date, so an activity can move to a plan date with nothing scheduled yet (spec FR-003; found in analysis I1).
     - **Effect on the check**: `PlanCheckRules` looks up only its entries' own dates, so the problems found do not change.
     - **Shared code**: the move endpoint builds the days with the same shared code (section 7).
  2. **Trial**: for each candidate, the saved snapshot with the entry moved there (section 5) is checked with `PlanCheckRules.Check` against the same planning days.
  3. **Kept**: a candidate is kept when the moved entry has no problem, and every other entry that has not started has no rule in its problems that it did not have before the move. Its overlaps can disappear; its trip can change, but a trip that becomes too long is a new `Travel` problem.
  4. **Order**: the same date first, nearest to the original start (earlier first on a tie), then the other dates in date order by start time. The first 3 are kept (spec FR-005).
- **Rationale**:
  - Using `PlanCheckRules` for every trial means an alternative is exactly what the next check accepts (spec SC-001, SC-004), and no rule is written twice (constitution I, DRY).
  - **Size**: at most 7 dates × 16 hours = 112 candidates per entry, each a check of at most a few dozen entries. That is well under a millisecond each, and under the spec's 5-second target with the forecast request included.
- **Alternatives considered**:
  - A separate rule set that only looks at suitable hours (`ActivityForecasts`). It would repeat the overlap, travel and "breaks no other activity" rules.
  - Re-running the feature 008 scheduler. It would move other activities and choose new places, which is out of scope.
- **Entry without its activity**: an entry whose activity cannot be found gets no alternatives, because its duration is unknown. Such an entry is a plan saved before feature 012 whose category was removed from the plan; `PlanCheckRules.ActivityOf` checks it as Indoor.

## 4. The plan's version: PostgreSQL `xmin`

- **Decision**: `SavedPlan` gets `uint Version`, mapped with `IsRowVersion()` to PostgreSQL's `xmin` system column, as `ActivityCategory` does (feature 003 research section 4).
  - The check returns it as `version`, and the move and remove requests send it back.
  - The server refuses with `409` and `code: "planChanged"` when the plan's version differs. That covers Edit plan, Rename, another tab's move or remove, and a duplicate's later changes.
  - EF Core adds the version to the UPDATE's WHERE clause, so a change that races in between the read and the save also ends as `planChanged` (`DbUpdateConcurrencyException`), never as a lost update.
- **Migration**: the model change needs a migration (`AddSavedPlanVersion`), but `xmin` is a system column, so it should create no column. Implementation confirms this from the generated migration.
- **Rationale**:
  - Spec FR-010, User Story 2 scenario 4.
  - It follows an existing pattern of the project and adds no stored data.
- **Alternatives considered**:
  - The check's `savedAt`. A rename does not change it, and two requests that read the same value can both save.
  - A hash of the snapshot. It costs work on every request and still leaves the race.

## 5. Moving and removing keep the places; trips are measured again

- **Decision**: A new static class `PlanScheduleChanges` builds the changed snapshot:
  - **Move**: the entry gets its new date, start and end, and the latest weather at its new start hour (`ScheduledWeather.At`, as the check shows it). It keeps its place, activity index and category. Every other entry keeps its saved weather (clarification).
  - **Remove**: the entry leaves `Scheduled` and is added to `Unscheduled` with the new reason `UnscheduledReason.Removed`.
  - **After either**: the scheduled list is sorted by date and start time, as stored lists are. The trips are measured again by a new `TravelDistanceRules.Remeasure`, which walks each date in start order with the places kept, using the same rounding and limit as feature 009, and recounts `TravelSummary.TripsOverLimit`.
  - Dates the change did not touch get the same trips back, because nothing they depend on changed.
- **Rationale**:
  - Spec FR-008 and FR-013, and the clarifications.
  - The saved plan keeps only the chosen place of each activity, so feature 009's place choice (`TravelDistanceRules.Apply`) cannot run again. It needs the category's place list.
- **Alternatives considered**:
  - Re-running `Apply`. It needs map data, which is out of scope.
  - Measuring only the touched dates. That is the same result for more code.
- **Storage**: `UnscheduledReason` is stored as a string in the snapshot JSON (`JsonStringEnumConverter`), so the new member needs no data migration. The response mapping that turns it into `"noPlace"` or `"noSuitableTime"` gains `"removed"`.

## 6. The weather shown for an alternative

- **Decision**: An alternative shows the weather at its start hour, as every schedule entry does (feature 008 FR-009, `ScheduledWeather.At`). Spec FR-006 first asked for "the worst wind, rain and temperature range"; it was changed during planning to the schedule's format.
- **Rationale**:
  - The moved entry is saved with exactly this weather, so the alternative and the entry after Accept show the same values.
  - All the alternative's hours already meet the limits, so their worst values add little.
- **Alternatives considered**: the worst values over the slot. That would be a second weather format on the same page.

## 7. Endpoints and service shape

- **Decision**:
  - **New controller**: `PlanScheduleChangesController`, with `POST /api/plans/{id}/schedule/{entryIndex}/move` and `.../remove`. `PlansController` is already 153 lines.
  - **New service**: `PlanScheduleChangeService` with `MoveAsync` and `RemoveAsync`. Both find the plan through `SavedPlanOwnership.FindOwnedAsync` before anything else, so a refused request never reaches the weather service. Then they compare the version, check the entry index and that the entry has not started.
  - **Move**: then gets the forecast through `WeatherForecastService` (the shared 30-minute cache, which records service errors as feature 015 does), builds the planning days, and asks `PlanAlternativeRules.Fits` whether the requested slot is still valid. It does not ask whether the slot is among the first three; any valid slot is accepted.
  - **Remove**: needs no forecast, so it works even when the weather service is down. It refuses an entry that has started, but does not require the entry to have a problem: the page offers Remove only for problems, and removing one of their own upcoming entries harms no one. This stays inside FR-001 (owner only).
  - **Result**: both save with `SavedAtUtc = now`, and return the plan as `GET /api/plans/{id}` does (`SavedPlanResponse`), so the page shows it without another request.
  - **Limits and errors**: both share the `PlanSetup` request limit (FR-017). A weather failure reaches `ApiExceptionHandler`, which answers 503 as for the check.
- **Rationale**:
  - Thin controllers, rules in services and static rule classes, and every class under 200 lines (constitution I, II).
  - The entry index is the entry's position in the checked plan's `Scheduled` list. The version (section 4) guarantees that position still means the same entry.
- **Alternatives considered**:
  - `PUT /api/plans/{id}` with a whole new schedule. The server would have to work out what changed, and the browser would send schedule data it must not be trusted with.
  - `DELETE` for remove. A body for the version is unusual on DELETE, and a query string would break the pattern of the other requests.

## 8. Frontend shape

- **Decision**:
  - **Types**: `PlanCheck` gains `version`; `PlanCheckEntry` gains `alternatives`.
  - **New store `usePlanAlternativesStore`**: holds the state of changes (`idle | applying | applied | noLongerFits | planChanged | weatherUnavailable | tooManyRequests | serverError`), the last request (for **Retry**), and the rejected alternatives of the current check, which are cleared by every new check (FR-011).
  - **New API file `api/planScheduleChangesApi.ts`**: the two requests.
  - **New component `entryAlternatives.tsx`**: renders an entry's alternatives inside `ScheduledDaySection`, below its "✗ Problem" reasons.
  - **Outcome messages**: shown in the existing "Plan check" region, so all announcements stay in one place.
  - **After a change**: the store puts the returned plan in `useSavedPlanStore` and starts a new check with `usePlanCheckStore`. Focus moves to the changed entry, or to the unscheduled heading after a remove (FR-019).
- **Rationale**:
  - The project rules: Zustand stores for shared and submission state, pages never call `fetch`, components in camelCase.
  - The check store and its states stay as they are.
- **Alternatives considered**: putting the change state in `usePlanCheckStore`. It would mix two responsibilities and grow that store past about 200 lines.

## 9. No new packages

Nothing new is needed on either side.

## 10. A plan with no scheduled activity

- **Decision**: When a plan has no scheduled activity, after the last one was removed or in a plan saved that way, the check answers with a new status, `"empty"`. It has no forecast and no entries, and it does not contact the weather service. The page shows "No activities are scheduled. Nothing to check." and offers no **Recalculate** (spec FR-014, Edge Cases; found in analysis U1).
- **Rationale**: feature 012 tests "every scheduled activity has started" with `All(...)`, which is true for an empty list, so the page would wrongly say "This plan's dates have passed".
- **Alternatives considered**:
  - Refusing to remove the last activity. That takes a choice away from the user.
  - Keeping the past-plan message. It is wrong.

## 11. Changes during implementation

Recorded for constitution VI. The changes made during implementation do not change the spec's behaviour, the contract's bodies or the data model. The fixes after the code review (last item) add the `started` refusal (spec FR-013) and the plan answers' `version` to the contract.

- **Plan dates for the check**: building every plan date's forecast day (analysis) moved out of `PlanCheckService` into `Services/PlanCheckDays.cs`, keeping the service under 200 lines. `PlanCheckRules.ActivityOf` became `internal` so `PlanScheduleChanges` reuses it.
- **Saved time**: a move or remove takes "now" from `ForecastPeriod`, the clock every planning rule already uses, instead of a separate `TimeProvider`. Tests still fix the time through `FixedTimeProvider`.
- **Start time in the request**: `MovePlanEntryRequest.StartTime` is a string read as `HH:mm` by the service, because no request carried a `TimeOnly` before. The JSON is the contract's (`"startTime": "14:00"`). The owner is checked before the fields, so another user's plan answers 403 even with a broken body.
- **Shared problem bodies**: the 404 ("This plan no longer exists.") and 409 bodies live in `Errors/SavedPlanProblems.cs`, and `PlansController` uses the same 404.
- **One status line**: "Applying changes…" and "✓ Success: Changes applied." are announced in the "Plan check" region's existing status line, before the check's own message, rather than in a second live region. The refusal and error messages are in `components/changeOutcome.tsx`.
- **Rejections**: cleared by a subscription to `usePlanCheckStore` whenever a check starts, so the check store needs no knowledge of alternatives.
- **Focus after a removal**: the "Could not be scheduled" heading got an id and `tabIndex=-1` (`scheduleView.tsx`). When every unscheduled activity was removed by the user, "No suitable time found for any activity" is not shown.
- **Empty plan**: the `"empty"` status also reaches `usePlanCheckStore`, `savedPlanView.tsx` and `planDetailsActions.tsx` (no **Recalculate**); its text is in `helpers/planProblemText.ts`.
- **Showing the changed plan**: `useSavedPlanStore` got `replace`, which shows the plan a move or remove returned without loading it again.
- **Styles**: the alternative button rule is `.entry-alternatives .alternative-actions button`, so it outranks the `.saved-plans td button` margin that made a full-width button wider than its card.
- **After the code review** (T042):
  - **Saved time**: a move or remove saves the time cut to whole microseconds, as PostgreSQL stores it, so the plan it answers with has the saved time the next check reads back. Otherwise the page took the check for a newer plan, loaded and checked twice, and lost the focus.
  - **Version in the plan answers**: `SavedPlanResponse` and `SavedPlanSummaryResponse` carry `version`. After a rename the page's check takes it while the saved time is still the checked one (`usePlanCheckStore.renamed`), so the next Accept is not refused.
  - **Rename, Save changes and Delete**: the version is checked on every update and delete of a plan, so these feature 011 actions now go through `Services/SavedPlanSaving.cs`. After a version clash they reload the plan and apply the change again (up to 3 times), so the last change wins as before; only a deleted plan answers 404.
  - **Removing a started activity**: refused with its own code, `started`, and "This activity has already started. It cannot be removed." (spec FR-013, contract).
  - **The page**: Recalculate clears the outcome of the last change; focus goes to the "Plan check" heading when the check after a change fails; Reject finds the next button without a CSS selector, so a name with a quote works; unscheduled activities are keyed by position.
