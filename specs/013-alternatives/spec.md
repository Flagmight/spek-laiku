# Feature Specification: Alternative Suggestions

**Feature Branch**: `013-alternatives`

**Created**: 2026-12-01

**Status**: Draft

**Input**: Feature 013 from the feature list in `docs/architecture.md` (section 6): "Alternative Suggestions: a user gets alternatives for a problem and accepts or rejects them. Covers FR-048 (the system MUST suggest alternatives for each detected plan problem, and the user MUST be able to accept or reject each alternative). Priority: Should. Depends on 012 Plan Problem Detection." It follows Journey 3 steps 3 to 5 in `docs/ux-design.md` (for each problem the system suggests a new time or a replacement activity that satisfies its own weather and schedule rules; the user accepts one suggestion and rejects another; the schedule is updated and saved; if the weather service is down, the saved plan stays unchanged and an error is shown), the Plan Problems and Alternatives states in section 6 ("No alternative found for this activity. Keep it or remove it.", "Error: The forecast could not be updated. Your saved plan is unchanged.", "✓ Success: Changes applied.") and the responsive row in section 8 (an option table on desktop, options as cards on phones with large tap targets). Saved plans only, for the Active Registered User who owns the plan, like feature 012.

## Clarifications

### Session 2026-12-01

- Q: Besides a new time for the problem activity, are replacement activities offered (another activity of the plan swapped in, or an activity of another category with a nearby place)? → A: No. Alternatives are new times for the same activity at its saved place, plus **Keep** or **Remove from schedule**. No map data request is needed (FR-002).
- Q: What happens on **Accept**? → A: Each **Accept** saves that change to the plan at once, shows "✓ Success: Changes applied." and checks the plan again, so the next alternatives always fit the updated plan (FR-008, FR-014).
- Q: When one activity has two or more problems, are its alternatives shown once for the activity or under each problem? → A: Once per activity: one set of up to 3 new times, each fixing all of its problems, below the list of its problems (FR-002).
- Q: When a change is applied, is the saved weather of the plan's other upcoming activities also updated to the latest forecast? → A: No. Only the moved entry gets the latest forecast weather; every other entry keeps its saved weather (FR-008), as the feature 012 check never rewrites saved weather.
- Q: Where on the plan page do an activity's alternatives and their buttons appear? → A: In the activity's schedule entry, below its "✗ Problem" reasons; the "Plan check" problem list keeps linking to the entry, as in feature 012 (FR-002).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See alternatives for each activity with a problem (Priority: P1)

Rūta opens her saved plan "Weekend in Kaunas". The plan check of feature 012 finds that Kayaking on Saturday 10:00–12:00 now has wind up to 9 m/s, above her limit of 8 m/s. Under that problem she sees up to three alternatives, each a new time for the same activity at the same place that fits its own limits and the rest of her plan: "Sat 21 Nov, 14:00–16:00" and "Sun 22 Nov, 10:00–12:00", each with the forecast weather for that time.

**Why this priority**: This is project FR-048's first half. Without it the user only knows what is broken (feature 012), not how to fix it short of regenerating the whole plan.

**Independent Test**: Save a plan whose Kayaking entry breaks its wind limit under the current forecast while another hour on the plan's dates fits. Open the plan and check that Kayaking lists that time as an alternative with its weather, and lists no time that breaks a rule.

**Acceptance Scenarios**:

1. **Given** a checked plan with a weather problem on Kayaking, **When** the check result is shown, **Then** Kayaking's schedule entry shows "Alternatives" below its "✗ Problem" reasons, with up to 3 new times, each with its date, start and end time and the forecast weather for that time.
2. **Given** alternatives are listed, **Then** each one keeps the activity's duration and place, starts on a plan date that has not passed and after the current time, and meets every rule of feature 012 FR-005 (its weather limits, daylight, no overlap, maximum travel distance), and moving the activity there breaks no rule of any other scheduled activity.
3. **Given** several times fit, **Then** times on the same date come first, nearest to the original start time, then times on the other plan dates in date order.
4. **Given** an activity with a problem for which no time fits, **Then** it shows "No alternative found for this activity. Keep it or remove it." with **Keep** and **Remove from schedule**.
5. **Given** an overlap problem between two activities, **Then** each of the two activities shows its own alternatives. **Given** one activity with two problems (for example wind and distance), **Then** it shows one set of alternatives, each of which fixes both.
6. **Given** a plan with no problems, a plan in the past or a failed check (feature 012 User Stories 2, 4 and 5), **Then** no alternatives are shown.

---

### User Story 2 - Accept an alternative (Priority: P1)

Rūta accepts "Sat 21 Nov, 14:00–16:00". Kayaking moves to that time in her saved plan, with its new weather, and the problem is gone.

**Why this priority**: The second half of project FR-048. Suggestions the user cannot use change nothing.

**Independent Test**: Accept an alternative and check that the saved plan, opened again later, shows the activity at the new time with no problem, and that every other activity is unchanged.

**Acceptance Scenarios**:

1. **Given** an alternative is shown, **When** the user selects **Accept** on it, **Then** the change is saved to the plan at once: the activity moves to the new date and time, and the problem is no longer listed after the plan is checked again.
2. **Given** an alternative was accepted and saved, **Then** the moved entry shows its new date and time, the latest forecast weather for that time and its travel information, the travel information of the entries after its old and new places on those dates is updated, "✓ Success: Changes applied." is announced, and the plan is checked again so the list of problems and alternatives is current.
3. **Given** the forecast changed between the check and **Accept** so that the alternative no longer fits, **When** the user accepts it, **Then** the saved plan is not changed, "This alternative no longer fits the forecast. Choose another." is shown and the plan is checked again.
4. **Given** the plan was changed elsewhere (another tab, Edit plan, Rename) after the check, **When** the user accepts an alternative, **Then** the saved plan is not changed, "This plan was changed since it was checked. It is checked again now." is shown and the check runs again.
5. **Given** the weather service fails when the user accepts, **Then** the saved plan is not changed and "Error: The forecast could not be updated. Your saved plan is unchanged." is shown with **Retry**.

---

### User Story 3 - Reject an alternative, keep or remove the activity (Priority: P2)

Rūta does not want to kayak on Sunday, so she rejects that alternative. For Picnic, which has no alternative, she selects **Remove from schedule**: it is listed with the unscheduled activities, and the rest of the plan stays as it is.

**Why this priority**: Rejecting is part of project FR-048, and "Keep it or remove it" is the documented answer when nothing fits. The plan is usable without it.

**Independent Test**: Reject one of two alternatives and check that only the other is shown. Remove an activity without alternatives and check that the saved plan lists it as unscheduled with the reason "Removed from the schedule".

**Acceptance Scenarios**:

1. **Given** alternatives are shown, **When** the user selects **Reject** on one, **Then** it is no longer shown, focus moves to the next alternative or to the activity's problems, and the saved plan is not changed.
2. **Given** the user rejected every alternative of an activity, **Then** the activity shows "No other alternative. Keep it or remove it." with **Keep** and **Remove from schedule**.
3. **Given** an activity offers **Keep**, **When** the user selects it, **Then** the saved plan is not changed and the problem stays marked "✗ Problem" with its reasons.
4. **Given** an activity offers **Remove from schedule**, **When** the user selects it, **Then** the activity is removed from the schedule and listed with the unscheduled activities with the reason "Removed from the schedule", the travel information of the next entry on that date is updated, "✓ Success: Changes applied." is announced and the plan is checked again.
5. **Given** the user rejected alternatives and later reopens the plan or selects **Recalculate**, **Then** all alternatives that still fit are shown again; rejections are not remembered.

---

### User Story 4 - Only the owner gets and applies alternatives (Priority: P1)

Only the Active Registered User who owns the plan can see its alternatives or change it with them.

**Why this priority**: The changes write to a saved plan, so access must hold on the server (constitution security principle, feature 012 FR-001).

**Independent Test**: Request alternatives and send an accept or remove for one plan as a Visitor, another Registered User, an Administrator and a Suspended user, and check that each is refused and the plan is unchanged.

**Acceptance Scenarios**:

1. **Given** a Visitor, **When** they request or apply an alternative, **Then** the server answers 401 and contacts no weather service.
2. **Given** another Registered User, an Administrator or a Suspended user, **When** they request or apply an alternative for the plan, **Then** the server answers 403 with no plan data and the plan is unchanged.
3. **Given** a deleted or unknown plan, **Then** the server answers 404.
4. **Given** the owner, **Then** an accepted alternative is checked again on the server against the saved plan and the latest forecast; a time, place or activity sent by the browser that is not a valid alternative is refused and changes nothing.

---

### User Story 5 - Keyboard, screen reader and phone (Priority: P2)

The alternatives are usable without a mouse, read correctly by a screen reader and fit on a 320 px screen.

**Why this priority**: Project NFR-010 to NFR-015, as for every page; the feature works without them for most users.

**Independent Test**: Use the alternatives with Tab and Enter only, with a screen reader, and at 320 px wide.

**Acceptance Scenarios**:

1. **Given** a keyboard user, **Then** every **Accept**, **Reject**, **Keep** and **Remove from schedule** button is reachable with Tab, works with Enter and Space, and names its activity and time ("Accept Kayaking, Sat 21 Nov 14:00–16:00").
2. **Given** a screen reader, **Then** each activity's alternatives are a labelled group, and "Applying changes…", "✓ Success: Changes applied." and the errors are announced without moving focus away from the user's place, except after a change, when focus moves to the changed schedule entry or, after removing, to the unscheduled list.
3. **Given** a wide screen, **Then** each activity's alternatives are a table with the columns Date and time, Weather and Actions. **Given** a phone, **Then** each alternative is a card with labelled values, and its buttons are full width with a touch target of at least 44 × 44 px, with no horizontal scrolling at 320 px.

---

### Edge Cases

- **Started activities**: activities that have started are not checked (feature 012) and get no alternatives; no alternative starts before the current time in Lithuania.
- **Last plan date passed except today**: alternatives use only the plan dates that are today or later and within the forecast period.
- **Indoor activity**: an indoor activity has no weather limits, so it can only have overlap, daylight (if it requires daylight) or distance problems; an indoor activity that does not require daylight has alternatives that say "Weather does not affect this indoor activity.", and one that requires daylight shows the forecast weather, as its schedule entry does.
- **Distance problem**: a new time on another date or in another order on the same date can fix it, because the previous activity changes; a time that would make the trip from or to another activity too long is not offered.
- **Moving changes others**: moving an activity changes which activity is "previous" for others on its old and new dates; an alternative that would break any other activity's rule is not offered (User Story 1 scenario 2).
- **Overlap with two problems**: accepting a new time for one activity of an overlap also clears the other's overlap problem on the next check.
- **Unscheduled activities**: activities that were not scheduled in the saved plan (no place, no suitable time) are not checked and get no alternatives, as in feature 012.
- **Removing the last scheduled activity**: allowed. The plan then has no scheduled activities, and the "Plan check" region shows "No activities are scheduled. Nothing to check." instead of the feature 012 past-plan message; the weather service is not contacted (FR-014; added during analysis).
- **Double select**: a second **Accept** or **Remove from schedule** while one is being applied does nothing; the buttons are marked unavailable until the result.
- **Request limit**: requests count towards the shared limit (project FR-049); a refused request changes nothing and shows "Error: Too many requests. Wait a minute and try again.".
- **Map data**: new times keep the saved place, so no map data request is needed, and the feature works while the map data servers are down. Replacement activities are not offered (Clarifications).

## Requirements *(mandatory)*

### Functional Requirements

**Access**

- **FR-001**: Only the plan's owner, a signed-in Active Registered User, MAY get alternatives for a saved plan or change it with them. The server MUST refuse anyone else as in feature 012 FR-001 (401 for a Visitor; 403 with no plan data for another user, an Administrator or a Suspended user; 404 for a deleted or unknown plan) and MUST NOT contact the weather service for a refused request.

**Which alternatives**

- **FR-002**: For each scheduled activity with one or more problems found by the feature 012 check, the system MUST offer one set of up to 3 alternatives, shown in that activity's schedule entry below its "✗ Problem" reasons; the "Plan check" problem list keeps linking to the entry (feature 012 FR-009). Each alternative MUST fix all of the activity's problems. An alternative is a new date and start time for the same activity, keeping its duration and saved place. Replacement activities (another activity of the plan swapped in, or an activity of another category) are not offered.
- **FR-003**: An alternative MUST start on a whole hour, on a plan date that is today or later in Lithuania and within the forecast period, after the current time, and MUST meet all rules of feature 012 FR-005 against the latest forecast: its saved weather limits for every hour, daylight when required, no overlap with another scheduled activity, and the maximum travel distance from the previous and to the next scheduled activity on its date.
- **FR-004**: An alternative MUST NOT be offered when moving the activity there would break any rule of another scheduled activity that has not started, on the old date or the new date. An activity that already breaks a rule may go on breaking it (for example its too-long trip may change length), but MUST NOT break a rule it did not break before.
- **FR-005**: Alternatives MUST be ordered: the same date first, nearest to the original start time (earlier before later when equally near), then the other plan dates in date order and, within a date, by start time.
- **FR-006**: Each alternative MUST show its date and time ("Sat 21 Nov, 14:00–16:00"), and its forecast weather at its start hour as schedule entries show it (feature 008 FR-009): wind (m/s), rain (mm/h) and temperature (°C) for an outdoor activity, or "Weather does not affect this indoor activity." for an indoor one (changed during planning, research section 6).
- **FR-007**: An activity with a problem but without an alternative MUST show "No alternative found for this activity. Keep it or remove it." with **Keep** and **Remove from schedule**.

**Accepting, rejecting, keeping and removing**

- **FR-008**: **Accept** MUST save that one change to the saved plan at once; accepted alternatives are never collected. Applying a change MUST update the moved entry's date, time, weather and travel information and the travel information of the entries it affects, and MUST update the plan's "Saved on" date and time, as saving changes does in feature 011. Every other entry MUST keep its saved weather.
- **FR-009**: Before changing the saved plan, the server MUST check the accepted alternative again against the saved plan and the latest forecast (as received no more than 30 minutes earlier, feature 012 FR-012). If it no longer fits, the plan MUST NOT change and the page MUST show "This alternative no longer fits the forecast. Choose another." and check the plan again.
- **FR-010**: If the saved plan changed after the check that offered the alternative, the server MUST refuse the change, the page MUST show "This plan was changed since it was checked. It is checked again now." and the check MUST run again.
- **FR-011**: **Reject** MUST hide that alternative on the page only and MUST NOT change the saved plan. When every alternative of an activity is rejected, the activity MUST show "No other alternative. Keep it or remove it." with **Keep** and **Remove from schedule**. Rejections MUST NOT be remembered after the page is left or checked again.
- **FR-012**: **Keep** MUST NOT change the saved plan; the problem stays marked as in feature 012 FR-010.
- **FR-013**: **Remove from schedule** MUST move the activity from the schedule to the unscheduled activities with the reason "Removed from the schedule", update the travel information of the next entry on that date, and update the plan's "Saved on" date and time. It needs no confirmation, because the user can add the activity again with **Edit plan**. An activity that has started by then MUST NOT be removed: the page MUST show "This activity has already started. It cannot be removed." and check the plan again (added after the code review).
- **FR-014**: After any change to the saved plan, the page MUST show and announce "✓ Success: Changes applied." and run the feature 012 check again, so the problems and alternatives shown are current. A plan with no scheduled activity left MUST show "No activities are scheduled. Nothing to check." in the "Plan check" region, without contacting the weather service, and MUST NOT offer **Recalculate**.
- **FR-015**: Only one change MAY be applied at a time on the page; while one is being applied, "Applying changes…" MUST be shown and announced, and the other change buttons MUST be marked unavailable.

**Failures**

- **FR-016**: When the weather service fails, does not answer in time or cannot be reached while getting alternatives or applying a change, the saved plan MUST NOT change and the page MUST show "Error: The forecast could not be updated. Your saved plan is unchanged." with **Retry**. Other failures MUST show "Error: Changes could not be applied. Try again." with **Retry**, and the saved plan MUST be unchanged.
- **FR-017**: Requests for alternatives and changes MUST count towards the shared request limit of features 004 to 007 and 012 (project FR-049). A refused request MUST NOT change the plan and MUST show "Error: Too many requests. Wait a minute and try again.".
- **FR-018**: A weather service failure MUST be recorded as a service error, without the user's identity (feature 015).

**Accessibility and layout**

- **FR-019**: Each activity's alternatives MUST be a labelled group. Every button MUST name its activity and, for an alternative, its date and time. Statuses and errors MUST be announced without moving focus; after a change, focus MUST move to the changed schedule entry, or after removing, to the unscheduled activities heading.
- **FR-020**: On wide screens each activity's alternatives MUST be a table with the columns "Date and time", "Weather" and "Actions"; on phone-sized screens each alternative MUST be a card with labelled values, its buttons full width with a touch target of at least 44 × 44 px, and no horizontal scrolling at 320 px.
- **FR-021**: `docs/ux-design.md` MUST be updated: the Plan Problems and Alternatives states in section 6 (alternatives shown, applying, applied, no longer fits, plan changed, no other alternative) and the layout row in section 8.

### Key Entities

- **Alternative**: one suggested change for one scheduled activity with problems, fixing all of them: the activity, its new date and start and end time, and the forecast weather for that time. It is computed from the saved plan and the latest forecast, and is not stored.
- **Plan Problem** (from feature 012): one broken rule of one scheduled activity, which the alternatives aim to fix.
- **Saved Plan** (from features 010 and 011): the plan as saved. Accepting an alternative or removing an activity changes its schedule and its "Saved on" date and time; nothing else.
- **Unscheduled Activity** (from feature 008): an activity of the plan without a place in the schedule, now with the new reason "Removed from the schedule".

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In 100% of test cases, every alternative shown meets all four rules of feature 012 FR-005 for its own activity and breaks no rule of any other activity that has not started.
- **SC-002**: A user can fix a problem with one alternative in at most 2 selections from opening the plan page (open the plan; accept), and the result is shown within 5 seconds when the weather service answers normally.
- **SC-003**: In 100% of test cases, a refused request (wrong user, changed plan, alternative no longer fitting, weather service failure, request limit) leaves the saved plan exactly as it was.
- **SC-004**: After accepting an alternative, the next check of the plan shows no problem for the moved activity in 100% of test cases where the forecast did not change in between.
- **SC-005**: Every action of the feature can be completed with the keyboard alone and at 320 px wide without horizontal scrolling.

## Assumptions

- **Same activity, same place**: an alternative time keeps the activity's saved place, so moving it needs no map data request. The saved plan keeps only the chosen place of each activity (feature 010), not the other nearby places.
- **Whole hours**: alternatives start on whole hours, as the forecast and schedule generation use hourly data (features 006 and 008).
- **Plan dates only**: alternatives use the plan's own dates. Adding dates, changing the location or the limits is done with **Edit plan** (feature 011).
- **Three alternatives**: up to 3 per problem keep the list short on a phone; more times can be found by rejecting, or with **Edit plan**.
- **Not remembered**: rejected alternatives are not stored; an alternative that still fits is offered again on the next check.
- **Saved plans only**: alternatives for a schedule that is not saved yet (Schedule Overview, step 4) are out of scope, as **Recalculate** is in feature 012.
- **Out of scope**: replacement activities, either another activity of the plan swapped in or an activity of another category with a new place; moving an activity to a new place; changing several activities with one selection; undo (the user can **Edit plan** or accept another alternative); notifications or emails; alternatives for unscheduled activities.
- **Dependencies**: features 010 and 011 (saved plans and Save changes), 012 (the check, its problems and texts), 006 (forecast and daylight), 008 and 009 (schedule rules and travel information) and 015 (service error records).
