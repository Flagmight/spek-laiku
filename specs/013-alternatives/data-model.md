# Data Model: Alternative Suggestions (013)

One stored change (the saved plan's version) and one new value in the stored snapshot. Everything else is computed per request and never stored.

## Stored

### SavedPlan (feature 010 entity, changed)

| Field | Change | Notes |
|---|---|---|
| `Version` (`uint`) | **new** | Mapped with `IsRowVersion()` to PostgreSQL's `xmin` system column (research section 4). It is not a real column. It changes on every update of the row: a move, a remove, Save changes, Rename. |
| `SavedAtUtc` | set by a move or remove | Set to now, as Save changes does (spec FR-008, FR-013), so the plan moves to the top of My plans. |
| `Snapshot.Schedule` | replaced by a move or remove | Built by `PlanScheduleChanges` (below). `Setup` and `Activities` never change. `LocationName` and `Dates` stay as they are, because the setup does not change. |

Migration: **`AddSavedPlanVersion`**. It records the row version in the model; with `xmin` it is expected to create no column (confirmed during implementation).

### UnscheduledReason (stored as a string in the snapshot JSON)

| Value | Status | Response | Text |
|---|---|---|---|
| `NoPlace` | existing | `"noPlace"` | "No place found" |
| `NoSuitableTime` | existing | `"noSuitableTime"` | "No suitable time found" |
| `Removed` | **new** | `"removed"` | "Removed from the schedule" |

Stored by name (`JsonStringEnumConverter`), so plans saved before this feature stay readable. A plan saved after it is read the same way.

## Computed (never stored)

### PlanAlternative

One alternative for one checked entry with problems (spec Key Entities).

| Field | Type | Rule |
|---|---|---|
| `Date` | `DateOnly` | One of the plan's dates (`Setup.Dates`) that the latest forecast covers, today or later (Lithuania), whether or not it has a scheduled activity (research section 3). |
| `StartTime` | `TimeOnly` | A whole planning hour that has not started. |
| `EndTime` | `TimeOnly` | `StartTime + DurationHours`, no later than 22:00. |
| `Weather` | `WeatherSnapshot` | At `StartTime`, as `ScheduledWeather.At` gives it (research section 6). |

Validity (research section 3), checked by `PlanAlternativeRules`:
- With the entry moved there (`PlanScheduleChanges.Move`), `PlanCheckRules.Check` finds no problem for the moved entry.
- No other entry that has not started gains a problem rule it did not have.
- The slot is not the entry's current date and start.

Order: same date first, nearest to the original start (earlier first on a tie), then later and earlier dates in date order by start time. At most 3.

### PlanCheck and PlanCheckEntry (feature 012 records, extended)

| Record | New field | Rule |
|---|---|---|
| `PlanCheck` | `Version` (`uint`) | The plan's version when it was read for the check. |
| `PlanCheck` | `Empty` (`bool`) | True when the plan has no scheduled activity; the answer then has no forecast and no entries, and the status is `"empty"` (research section 10). |
| `PlanCheckEntry` | `Alternatives` (list of `PlanAlternative`) | Empty for a past entry, for an entry without problems, and for an entry whose activity cannot be found. Otherwise up to 3. |

### Change requests (server side)

| Operation | Input | Checks, in order | Effect |
|---|---|---|---|
| Move | plan id, entry index, version, date, start time | 1. owner (401/403/404) → 2. version (409 `planChanged`) → 3. index in range (400) → 4. entry not started (409 `noLongerFits`) → 5. forecast (503) → 6. `PlanAlternativeRules.Fits` (409 `noLongerFits`) | The entry moves; it gets the latest weather at its new start; trips are measured again; `SavedAtUtc = now`. |
| Remove | plan id, entry index, version | 1. owner → 2. version → 3. index in range → 4. entry not started (409 `noLongerFits`) | The entry moves to `Unscheduled` with `Removed`; trips are measured again; `SavedAtUtc = now`. |

A save that loses a race with another change of the same plan ends as `409 planChanged` (EF Core concurrency on `Version`).

### PlanScheduleChanges (static)

- `Move(snapshot, index, date, start, weather)`: the entry with its new date, start, end (from its activity's duration) and weather. Its place, category, activity index and name are kept. Then the list is sorted and the trips are measured again.
- `Remove(snapshot, index)`: the entry is taken out of `Scheduled` and `UnscheduledActivity(name, Removed)` is appended. Then the trips are measured again.
- `TravelDistanceRules.Remeasure(scheduled, maxDistanceKm)`: per date in start order, the first entry gets no trip and each later one gets a `TravelLeg` from the previous entry's place, using feature 009's rounding and `OverLimit` rule. `TravelSummary` is recounted.

## Frontend state

### Types (`types/planCheck.ts`, extended)

- `PlanCheck.version: number`
- `PlanCheckEntry.alternatives: PlanAlternative[]`, where `PlanAlternative = { date, startTime, endTime, weather }`
- `UnscheduledReason` gains `"removed"` (`types/planSchedule.ts`).

### usePlanAlternativesStore (new)

| Field | Values |
|---|---|
| `status` | `idle`, `applying`, `applied`, `noLongerFits`, `planChanged`, `weatherUnavailable`, `tooManyRequests`, `serverError` |
| `lastRequest` | The last move or remove request, for **Retry**. |
| `rejected` | Keys (`entryIndex-date-startTime`) of the alternatives rejected since the last check. Cleared when a new check starts. |
| `focusTarget` | The changed entry (by date and start) or `"unscheduled"`, for the page to move focus to after the plan reloads. |
| actions | `move(planId, entryIndex, alternative)`, `remove(planId, entryIndex)`, `reject(key)`, `retry()`, `reset()` |

- **During a change**: one change at a time; while `applying`, other changes do nothing (FR-015).
- **On success**: the returned plan goes into `useSavedPlanStore` and `usePlanCheckStore.check(planId)` runs again (FR-014).
- **`planChanged`**: the plan is loaded again, then checked again.
- **`noLongerFits`**: the plan is checked again (FR-009, FR-010).
- **When the page closes**: the store is reset.
