# API Contract: Alternatives (check extension, move, remove)

**Date**: 2026-12-01 | **Plan**: [plan.md](../plan.md) | **Data model**: [data-model.md](../data-model.md)

This contract makes one additive change to feature 012's `GET /api/plans/{id}/check` ([../../012-plan-problems/contracts/plan-check-api.md](../../012-plan-problems/contracts/plan-check-api.md)) and adds two endpoints. No existing field changes meaning, and `GET /api/plans/{id}` is unchanged apart from the new unscheduled reason `"removed"`.

Common rules, for all three endpoints:
- **Authorization**: policy `ActiveRegisteredUser`. Not signed in → **401** with no body; an Administrator or a Suspended user → **403**.
- **Ownership**: another user's plan → **403** with the standard problem body and no plan data. An unknown or deleted plan → **404** with `"detail": "This plan no longer exists."`.
- **Order of checks**: authorization and ownership come before anything else. A refused request never contacts the weather service and changes nothing (spec FR-001).
- **Rate limit**: policy `PlanSetup`, shared as in feature 012. **429** with the standard body (spec FR-017).
- **Weather service failure**: **503** with `"service": "forecast"`, as for the check (spec FR-016). The saved plan is unchanged.
- **Format**: dates are `yyyy-MM-dd`, times `HH:mm` in Lithuanian time; JSON is camelCase.

## GET /api/plans/{id}/check (extended)

Two new fields; everything else is as in feature 012.

```json
{
  "savedAt": "2026-11-18T12:05:00Z",
  "version": 48213,
  "status": "checked",
  "forecastUpdatedAt": "14:05",
  "entries": [
    {
      "date": "2026-11-21",
      "startTime": "10:00",
      "endTime": "12:00",
      "activityName": "Kayaking",
      "past": false,
      "weather": { "temperatureC": 6.5, "rainMmPerHour": 0.0, "windMs": 7.2, "isIndoor": false },
      "problems": [ { "rule": "wind", "time": "11:00", "value": 9.0, "limit": 8.0, "...": "as in feature 012" } ],
      "alternatives": [
        { "date": "2026-11-21", "startTime": "14:00", "endTime": "16:00",
          "weather": { "temperatureC": 7.0, "rainMmPerHour": 0.0, "windMs": 5.1, "isIndoor": false } },
        { "date": "2026-11-21", "startTime": "15:00", "endTime": "17:00",
          "weather": { "temperatureC": 6.8, "rainMmPerHour": 0.0, "windMs": 4.9, "isIndoor": false } },
        { "date": "2026-11-22", "startTime": "10:00", "endTime": "12:00",
          "weather": { "temperatureC": 5.9, "rainMmPerHour": 0.1, "windMs": 6.0, "isIndoor": false } }
      ]
    }
  ]
}
```

- **`version`**: the plan's version when it was read. It is sent back with a move or remove. It is present in every answer.
- **`status`**: `"checked"` or `"allPast"` as in feature 012, or, new, `"empty"` when the plan has no scheduled activity (research section 10). `"empty"` comes with `"forecastUpdatedAt": null` and `"entries": []`, and the weather service is not contacted.
- **Alternatives for every plan date**: alternatives may fall on any plan date the forecast covers, including a date with no scheduled activity (research section 3).
- **`alternatives`**:
  - Present on every entry: `[]` for a past entry, an entry without problems, or an entry whose activity cannot be found.
  - Otherwise 0 to 3 alternatives, in the order of spec FR-005.
  - An entry's position in `entries` is its **entry index** for the requests below.

## POST /api/plans/{id}/schedule/{entryIndex}/move

Moves one scheduled entry to an alternative's date and start time and saves the plan (spec FR-008, FR-009, FR-010).

**Request**

```json
{ "version": 48213, "date": "2026-11-21", "startTime": "14:00" }
```

- `entryIndex` (route) is the entry's position in the check's `entries`; it must be an integer of 0 or more.
- All three body fields are required.
- **400**: a missing or malformed field, or an `entryIndex` outside the plan's schedule. Standard validation body: `errors.version`, `errors.date`, `errors.startTime` or `errors.entryIndex`.

**Server checks**, after authorization and ownership:
1. `version` equals the plan's version, or **409 `planChanged`**.
2. The index is in range, or **400**.
3. The entry has not started, or **409 `noLongerFits`**.
4. The latest forecast (cache at most 30 minutes old) is fetched, or **503**.
5. The slot (`date`, `startTime`, the activity's duration) is a valid alternative (data-model "PlanAlternative" validity), or **409 `noLongerFits`**. It need not be one of the three that were shown.

**200 OK**: the updated plan, exactly as `GET /api/plans/{id}` returns it (`SavedPlanResponse`), with the new `savedAt`. In it:
- The moved entry is at its new date and time, with the latest weather at its new start.
- Its trip and the trips around its old and new positions are measured again.
- Every other entry keeps its saved weather.

**409 Conflict**: standard problem body with a `code` extension:

```json
{ "type": "...", "title": "Conflict.", "status": 409, "code": "planChanged",
  "detail": "This plan was changed since it was checked. It is checked again now." }
```

```json
{ "type": "...", "title": "Conflict.", "status": 409, "code": "noLongerFits",
  "detail": "This alternative no longer fits the forecast. Choose another." }
```

A save that loses a race with another change of the same plan also gives `planChanged`.

## POST /api/plans/{id}/schedule/{entryIndex}/remove

Moves one scheduled entry to the unscheduled activities with the reason `"removed"`, and saves the plan (spec FR-013).

**Request**

```json
{ "version": 48213 }
```

**Server checks**: the same as for a move, without steps 4 and 5. The weather service is never contacted, so Remove also works while it is down.

**200 OK**: the updated plan (`SavedPlanResponse`).
- The entry is no longer scheduled.
- `schedule.unscheduled` ends with `{ "activityName": "Picnic", "reason": "removed" }`.
- The trip of the next entry on that date is measured again.

**409**: `planChanged`, or `started` for an entry that has started (changed after the code review, which found the move message did not fit a removal):

```json
{ "type": "...", "title": "Conflict.", "status": 409, "code": "started",
  "detail": "This activity has already started. It cannot be removed." }
```

## Version in the plan answers (added after the code review)

`GET /api/plans/{id}`, the move and remove answers (`SavedPlanResponse`) and the plan summaries of `GET /api/plans`, Save, Duplicate and Rename (`SavedPlanSummaryResponse`) also carry `version`. After a rename the plan page takes the new version for its check, but only while the plan's `savedAt` is still the checked one; a schedule change made elsewhere is still refused with `planChanged`.

## Rename, Save changes and Delete during a change (added after the code review)

The version is checked on every update and delete of a plan. Rename, Save changes and Delete (feature 011) are not checked against a version: when another request changed the plan in between, they reload it and apply the change again, so the last change wins as before feature 013. Only a plan that was really deleted answers 404.

## Unscheduled reason (all plan responses)

`reason` is `"noPlace"`, `"noSuitableTime"` or, new, `"removed"`. The page shows it as "Removed from the schedule".
