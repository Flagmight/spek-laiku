# Feature Specification: UI Polish

**Feature Branch**: `018-ui-polish`
**Created**: 2026-11-30
**Status**: Draft
**Input**: Small usability fixes on existing pages, from the project owner's review document "Problemstofix.docx" (2026-11-26): (1) on Activity selection, move each activity's weather limits into a collapsed "Advanced settings" section below "Requires daylight", opened by a blue link-style toggle; untouched limits keep their current defaults; (2) on Places and forecast, collapse each activity's list of places behind an arrow toggle, because users may not understand the list; (3) add a gap between the "Generate schedule" and "Back" buttons; (4) on Schedule overview, "Back" takes the user to My plans once the plan has been saved; (5) on My plans, "Open" becomes a real button, and plan names and locations no longer break in the middle of a word. Frontend only; no server, API or database change.

## Clarifications

### Session 2026-11-30

- Q: If the user never opens "Advanced settings", which weather limits apply to an activity? → A: The defaults the activity has today (from its category). Hiding the fields changes only the page, not the schedule (FR-002).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Activity settings show the essentials first (Priority: P1)

As a user setting up a plan, I want each activity to show only the duration and "Requires daylight" at first, with the weather limits under "Advanced settings", so that the step is short and I am not asked to decide on numbers I do not understand.

**Why this priority**: The Activity selection step is on every plan's path, and it is the longest form in the application. Four limit fields per outdoor activity make it hard to read.

**Independent Test**: Add Cycling to a plan. Only "Duration (h)", "Requires daylight", "Advanced settings" and "Remove" are shown. Select Continue without opening Advanced settings: step 3 shows "Wind up to 10 m/s · Rain up to 1 mm/h · 5 to 32 °C" for Cycling, as today.

**Acceptance Scenarios**:

1. **Given** an outdoor activity on the Activity selection step, **When** the step opens or the activity is added, **Then** the activity shows "Duration (h)", "Requires daylight", a collapsed "Advanced settings" toggle below "Requires daylight", and "Remove"; the four weather limit fields are not shown.
2. **Given** a collapsed "Advanced settings", **When** the user selects it (mouse, Enter or Space), **Then** "Max wind (m/s)", "Max rain (mm/h)", "Min temperature (°C)" and "Max temperature (°C)" appear below it with their current values and hints, and the toggle is announced as expanded.
3. **Given** an open "Advanced settings", **When** the user selects it again, **Then** the four fields are hidden, their values are kept, and the toggle is announced as collapsed.
4. **Given** an activity whose Advanced settings were never opened, **When** the user selects Continue, **Then** the activity is checked and scheduled with exactly the limits it would have had before this feature.
5. **Given** an activity whose limits were changed in Advanced settings, **When** the section is collapsed and the user selects Continue, **Then** the changed limits are used.
6. **Given** an indoor activity, **When** it is shown, **Then** there is no "Advanced settings" toggle, because an indoor activity has no weather limits (as today).
7. **Given** a weather limit that is not accepted on Continue, **When** the errors are shown, **Then** that activity's Advanced settings opens by itself, the message is shown next to the field, and the error summary link moves focus to the field.

---

### User Story 2 - Places are explained and do not crowd step 3 (Priority: P1)

As a user on Places and forecast, I want each activity's places folded behind a labelled arrow, with a sentence saying what they are, so that I can see every activity's result at a glance and open the places only when I want them.

**Why this priority**: Up to five places per activity, each with three lines, push the forecast result and "Generate schedule" far down the page, and the review found the list confusing.

**Independent Test**: Open step 3 for a plan with Cycling that has five nearby places. Cycling shows "▸ Places (5)" and a short explanation, its summary line, its forecast result and "Show forecast details"; the places appear only after "Places (5)" is selected.

**Acceptance Scenarios**:

1. **Given** an activity with one or more places, **When** step 3 shows it, **Then** the activity shows a collapsed toggle "Places (N)" with a right-pointing arrow, where N is the number of places, and below it the text "Places near your location where you can do this activity, nearest first."; the places themselves are not shown.
2. **Given** a collapsed places toggle, **When** the user selects it, **Then** the arrow points down, the toggle is announced as expanded, and the list of places is shown exactly as today (name, distance and area, "View on map").
3. **Given** an open places toggle, **When** the user selects it again, **Then** the list is hidden and the toggle is announced as collapsed.
4. **Given** an activity, **When** its places are collapsed, **Then** its summary line ("Outdoor · 2 h · …"), its forecast result message and "Show forecast details" are still shown.
5. **Given** an activity with no place within the search radius, **When** step 3 shows it, **Then** there is no toggle: "✗ No place found within N km." with "Remove" and "Change activity" is shown as today.
6. **Given** the places are being asked for again or could not be loaded, **When** step 3 shows the activity, **Then** "Getting nearby places…" or "Not available" is shown as today, without a toggle.

---

### User Story 3 - Clear buttons and a sensible way out after saving (Priority: P2)

As a user finishing a plan, I want the step buttons to be clearly separate, and "Back" after saving to take me to My plans, so that I do not press the wrong button or return to editing a plan I have already saved.

**Why this priority**: Both are small fixes on the main path. Neither blocks the user today.

**Independent Test**: On step 3, "Generate schedule" and "Back" have a visible gap. Generate and save a plan on step 4, then select "Back to My plans": My plans opens with the new plan in the list.

**Acceptance Scenarios**:

1. **Given** Places and forecast, **When** "Generate schedule" and "Back" are shown side by side, **Then** there is a visible gap of at least 8 px between them.
2. **Given** Schedule overview before the plan is saved in this visit, **When** the user selects "Back", **Then** Places and forecast opens, as today.
3. **Given** Schedule overview after "✓ Success: Plan saved." is shown, **When** the page shows its bottom button, **Then** the button reads "Back to My plans", and selecting it opens My plans, where the saved plan is listed.
4. **Given** Schedule overview after changes to a saved plan were saved (feature 011 editing), **When** the user selects "Back to My plans", **Then** My plans opens.

---

### User Story 4 - My plans is easy to read and act on (Priority: P2)

As a Registered User, I want My plans to show plan names and locations as whole words, with Open, Duplicate and Delete as three matching buttons in one row, so that I can find a plan and act on it without guessing.

**Why this priority**: My plans is the page users return to most, but the current layout still works.

**Independent Test**: Sign in with plans named "EditMuseum" and "TestPlanWork" in Klaipėda, Panevėžys and Kaunas. On a 1280 px wide screen every name, location, date and saved time is shown in whole words, and each row has Open, Duplicate and Delete as matching buttons on one line. At 390 px the plans are cards, as today.

**Acceptance Scenarios**:

1. **Given** My plans on a desktop screen (1024 px and wider), **When** the list is shown, **Then** no plan name, location, date or saved time is broken in the middle of a word, and Open, Duplicate and Delete sit on one line in each row with the same spacing between them.
2. **Given** My plans, **When** a row is shown, **Then** "Open" looks like Duplicate and Delete (a bordered button with the same size and colours), and selecting it opens the plan as today. Screen readers still hear "Open <plan name>".
3. **Given** the saved plans block on Home, **When** it is shown, **Then** "Open" has the same button look as on My plans.
4. **Given** a screen narrower than 1024 px, **When** My plans is shown, **Then** each plan is a card as in feature 010 (name as the title, "Location: …", "Dates: …", the saved time, and the buttons below), and there is no horizontal scrolling down to 320 px.
5. **Given** a single word longer than the space it has (for example a very long plan name without spaces), **When** it is shown, **Then** it may wrap inside the word rather than widen the page.

### Edge Cases

- The user opens Advanced settings, changes a limit, goes to step 3 and comes back with Back: every activity's Advanced settings starts collapsed again; the changed values are kept and shown when it is opened.
- Two activities of the same category ("Cycling" and "Cycling 2"): each has its own Advanced settings toggle, opened and closed separately.
- The user changes a limit to an invalid value and collapses Advanced settings before Continue: Continue reports the error, and the section opens by itself (User Story 1 scenario 7).
- A limit error comes from the server after Continue: the same as above.
- An activity is removed on step 3 or a Retry reloads the places: the remaining activities' places toggles keep their open or closed state where the activity still has places; a toggle that appears after a Retry starts collapsed.
- A plan has exactly one place for an activity: the toggle reads "Places (1)".
- Saving fails on step 4: "Back" stays "Back" and returns to Places and forecast, because nothing was saved.
- After saving, the user uses the progress bar instead of "Back to My plans": it behaves as today.
- The user is on My plans when a long plan name wraps onto two lines: it wraps between words, and the row's buttons stay on one line.
- Zooming My plans to 200%: the page switches to cards instead of breaking words or scrolling sideways.

## Requirements _(mandatory)_

IDs in this specification are local to this feature. The related earlier features are listed in the traceability table at the end.

### Functional Requirements

- **FR-001**: On the Activity selection step, each outdoor activity MUST show its weather limit fields ("Max wind (m/s)", "Max rain (mm/h)", "Min temperature (°C)", "Max temperature (°C)") inside an "Advanced settings" section placed below "Requires daylight" and above "Remove". The section MUST be collapsed when the step opens and when an activity is added. Duration and "Requires daylight" MUST stay visible.
- **FR-002**: Collapsing or never opening "Advanced settings" MUST NOT change any value. An activity's limits MUST be checked, saved and used for the forecast and the schedule exactly as before this feature, whether the section was opened or not.
- **FR-003**: "Advanced settings" MUST be a single control that looks like a blue link with an arrow showing its state, can be used with the mouse, Enter and Space, and reports to assistive technology whether it is expanded and which fields it controls. Each activity's toggle MUST be named for that activity for screen readers (for example "Advanced settings, Cycling 2").
- **FR-004**: When Continue finds an error in a weather limit, the activity's "Advanced settings" MUST open by itself before the error summary and first-error focus are applied, so every error is visible next to its field.
- **FR-005**: Indoor activities MUST NOT show an "Advanced settings" toggle.
- **FR-006**: On Places and forecast, each activity with one or more places MUST show its places collapsed behind a toggle reading "Places (N)" with an arrow that points right when collapsed and down when expanded, followed by the text "Places near your location where you can do this activity, nearest first." The toggle MUST start collapsed each time the page opens and MUST report its state to assistive technology.
- **FR-007**: Opening the places toggle MUST show the same list as before this feature (name, distance and area, "View on map" opening in a new tab). The activity's summary line, forecast result message and "Show forecast details" MUST stay outside the toggle and always be shown.
- **FR-008**: An activity with no place, places being loaded again, or places that could not be loaded MUST show the same content as before this feature, without a toggle.
- **FR-009**: Buttons and button-styled links shown side by side in the plan steps, including "Generate schedule" and "Back" on Places and forecast, MUST have a visible gap of at least 8 px between them. On phone-sized screens they MUST be full width and stacked, as `docs/ux-design.md` section 8 requires. Today they are inline at every width, so this is a small change on phones.
- **FR-010**: On Schedule overview, after the plan has been saved in this visit (a new plan or changes to a saved plan), the bottom button MUST read "Back to My plans" and open My plans. Before a successful save, or after a failed save, it MUST read "Back" and open Places and forecast as today.
- **FR-011**: In the saved plans list on My plans and on Home, "Open" MUST look and size like the other row buttons (bordered, same padding, colours and minimum size) while still opening the plan and keeping its screen reader name "Open <plan name>".
- **FR-012**: On desktop screens (1024 px and wider), the My plans table MUST show plan names, locations, dates and saved times broken only between words, and MUST show Open, Duplicate and Delete on one line with equal spacing in each row. A single word longer than its column MAY wrap inside the word. The Home saved plans block keeps its current layout and only gets the Open button of FR-011.
- **FR-013**: Below 1024 px, where the My plans table cannot show its columns without breaking words, My plans MUST use the card layout of feature 010 instead. No width down to 320 px, and no zoom up to 200%, MUST cause horizontal scrolling.
- **FR-014**: Every changed page MUST keep its headings, tab title, progress bar, messages, keyboard order and focus behaviour from the earlier features, except where this specification changes them.
- **FR-015**: `docs/ux-design.md` MUST be updated to describe the Advanced settings section, the places toggle, the "Back to My plans" button and the My plans row buttons.

### Key Entities

No data changes. The feature changes only how existing activity settings, places and saved plans are shown.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: An outdoor activity on the Activity selection step shows at most 3 controls (duration, daylight, Advanced settings) before "Remove", down from 6.
- **SC-002**: For the same plan and dates, the schedule generated without opening Advanced settings is identical to the schedule generated before this feature.
- **SC-003**: On Places and forecast, no place of any activity is shown until that activity's places toggle is opened, so "Generate schedule" follows the activities' summaries and forecast results directly.
- **SC-004**: After saving a plan, the user reaches My plans in 1 selection from the Schedule overview.
- **SC-005**: On My plans at 1280 px, 0 plan names, locations, dates or saved times are broken in the middle of a word, and every row shows its 3 buttons on one line.
- **SC-006**: Every changed page has no horizontal scrolling at 1280, 768, 390 and 320 px, and every new toggle can be used with the keyboard alone and is announced as expanded or collapsed.

## Assumptions

- The default limits are the ones the activity gets today from its category (feature 005). This feature does not change those defaults, the allowed ranges or the checks.
- Advanced settings starts collapsed every time the Activity selection step opens. The user sees changed limits on step 3 in the activity's summary line ("Wind up to … · Rain up to … · … °C"), so the open state does not need to be remembered.
- The administrator's Activity categories page also shows weather limit fields. It is not part of the review and is not changed.
- The explanation sentence under the places toggle answers the review's point that users may not know what the list means. Its exact wording can be changed in review.
- The button after saving reads "Back to My plans" rather than "Back", so the user knows where it goes. The existing "Go to My plans" link in the success message stays.
- Saving does not clear the plan in progress; the progress bar still works after saving as it does today.
- The page content is narrow on every screen size today, which is why the My plans table is squeezed on a desktop. The technical plan decides whether My plans gets more room on wide screens, a compacter "Saved" column, or the cards from a wider breakpoint, as long as FR-012 and FR-013 are met.
- On narrow screens My plans keeps the cards of feature 010 rather than scrolling sideways, because `docs/ux-design.md` section 8 allows no horizontal-scroll views. The review's "might need some thinking" point about phones is covered by that existing layout.
- The Home saved plans block is not widened. It has five columns with only Open, inside the normal page width, which leaves too little room for fixed columns. The review's layout point was about My plans, so Home keeps its layout and only gets the Open button (FR-011, FR-012).
- The 8 px gap follows the spacing already used between the row buttons of feature 011.
- The interface uses one language.

## Dependencies

- Feature 005 Activity Selection (merged): the activity settings, defaults from the category, Continue checks, error summary and first-error focus.
- Feature 006 Hourly Forecast (merged): the activity summary line, forecast result message and "Show forecast details" on step 3.
- Feature 007 Nearby Places (merged): the places list, the no-place flag and the loading and unavailable states on step 3.
- Feature 008 Generate Schedule (merged): the Schedule overview page and its "Back" button.
- Feature 010 Save and View Plans (merged): saving a plan, the saved plans table and cards on My plans and Home.
- Feature 011 Plan Management (merged): Duplicate, Delete and saving changes to a saved plan.
- Related UX material: Screens 5 to 8, Form 4 and the responsive rules in section 8 of `docs/ux-design.md`.

## Scope Boundaries

**In scope**: the Advanced settings section on Activity selection; the places toggle and its explanation on Places and forecast; button spacing on the plan steps; "Back to My plans" after saving; the Open button on My plans and Home; the whole-word layout of My plans; and the matching updates to `docs/ux-design.md`.

**Out of scope**: changing default limits, ranges or checks; the administrator's Activity categories form; changing what places are found or how they are ordered; changing the schedule; new columns, sorting or filtering on My plans; and any server, API or database change.

## Traceability to earlier features

| Source | Covered by |
| --- | --- |
| Review item: weather limits under "Advanced settings" (feature 005 FR-008, FR-010) | FR-001 to FR-005, User Story 1 |
| Review item: untouched limits keep their defaults | FR-002, SC-002 |
| Review item: places behind an arrow (feature 007 FR-017 to FR-019) | FR-006 to FR-008, User Story 2 |
| Review item: gap between "Generate schedule" and "Back" | FR-009 |
| Review item: Back after saving goes to My plans (feature 008, feature 010) | FR-010 |
| Review item: Open as a button, no broken names or locations (feature 010, feature 011 FR-019) | FR-011 to FR-013, User Story 4 |
| NFR-004 (keyboard use) | FR-003, FR-006, FR-014 |
| NFR-011 (desktop and mobile layout) | FR-009, FR-012, FR-013 |
| UX design section 8 (no horizontal scrolling, cards on narrow screens) | FR-013 |
| Constitution VI (documentation updated with the change) | FR-015 |
