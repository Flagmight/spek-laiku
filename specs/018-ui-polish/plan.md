# Implementation Plan: 018-ui-polish

**Branch**: `018-ui-polish` | **Date**: 2026-11-30 | **Spec**: [specs/018-ui-polish/spec.md](spec.md)

**Input**: Feature specification from `/specs/018-ui-polish/spec.md`

## Summary

This feature makes five small usability fixes from the project owner's review. All of them are in the frontend.

1. **Activity selection**: An outdoor activity's four weather limits move into a collapsed "Advanced settings" section below "Requires daylight". The values, defaults and checks do not change. The section opens by itself when Continue finds a limit error.
2. **Places and forecast**: Each activity's places fold behind "▸ Places (N)", with one explaining sentence. The summary line, forecast result and "Show forecast details" stay visible.
3. **Places and forecast**: "Generate schedule" and "Back" get an 8 px gap.
4. **Schedule overview**: After a successful save, the bottom link is "Back to My plans" to `/plans`.
5. **My plans**: "Open" looks like a button. From 1024 px My plans gets a 60rem page and a table with fixed column widths that wraps only between words, with the three row actions on one line. Below that it uses the existing cards. The Home block gets only the Open button style and keeps its layout.

The technical approach is in [research.md](research.md):

- A shared `DisclosureButton` component (section 2).
- Local open state (section 3).
- Advanced settings forced open by errors (section 4).
- A `NearbyPlacesList` component that is only mounted when places exist (section 5).
- A `step-actions` flex row (section 6).
- The save status read from `useSavePlanStore` (section 7).
- A `wide-page` class read with `:has()`, plus fixed table layout (section 8).

## Technical Context

**Language/Version**: TypeScript with React 19, built with Vite. Unchanged. No backend change.

**Primary Dependencies**: Existing only: React, React Router, Zustand. **No new npm or NuGet package** (research section 1).

**Storage**: None. **No API, database or migration change** ([data-model.md](data-model.md)).

**Testing**: Vitest and React Testing Library in `frontend/src/tests/`.

- `ActivitySelectionPage.test.tsx`:
  - An outdoor activity shows Duration, Requires daylight, a collapsed "Advanced settings, <name>" (`aria-expanded="false"`) and Remove, and no limit fields.
  - Opening shows the four fields with their category defaults and hints. Closing hides them and keeps typed values.
  - An indoor activity has no toggle.
  - Continue without opening sends the category defaults in the request, the same body as before this feature.
  - A server limit error opens the section, shows the message next to the field, and the first-error focus and the error summary link land on the field.
  - Two activities of one category toggle separately.
  - Back to step 2 starts collapsed with the values kept.
- `PlacesAndForecastPage.test.tsx`:
  - An activity with places shows the heading button "Places (N), <name>" collapsed, the hint text, the summary line, the forecast result and "Show forecast details", and no "View on map" links.
  - Opening shows the list as before; closing hides it.
  - No-place, loading and unavailable states have no toggle.
  - "Places (1)" for one place.
  - Removing one activity keeps another's open state.
  - The "Generate schedule" and "Back" row has the class `step-actions`.
- `ScheduleOverviewPage.test.tsx`:
  - Before saving: "Back" goes to `/plan/places`.
  - After "✓ Success: Plan saved.": "Back to My plans" opens My plans with the plan listed.
  - After saving changes to a saved plan (feature 011): the same.
  - A failed save keeps "Back".
- `MyPlansPage.test.tsx` and `HomePage.test.tsx`:
  - Open is a link named "Open <plan>" with the class `row-action`, inside `.row-actions` together with Duplicate and Delete (My plans) or alone (Home), and still opens the plan.
  - My plans content is inside `.wide-page`.
- `responsive.test.tsx` (stylesheet rules, because jsdom does no layout):
  - From 64em, `.wide-page .saved-plan-list` has `table-layout: fixed`, `overflow-wrap: break-word` cells, and a 19rem actions column that holds the three buttons on one line. After the code review (T033) `.row-actions` keeps `flex-wrap: wrap`, so enlarged text spacing wraps the buttons instead of overflowing.
  - `.row-actions` has `gap: 8px`.
  - No fixed layout applies outside `.wide-page`, so Home is unchanged.
  - From 64em, `body:has(.wide-page)` widens `main` and the navigation to 60rem.
  - Below 64em, `.wide-page .saved-plan-list` stays as cards.
  - `.step-actions` has an 8 px gap and stacks on phones.
  - `.link-button` and the toggles keep 44 × 44 px targets.
  - The existing card rules (`overflow-wrap: anywhere`) stay.
- `keyboard.test.tsx`, `accessibility.test.tsx`:
  - Both toggles work with Enter and Space and report `aria-expanded` and `aria-controls`.
  - Their names start with the visible text.
  - Existing flows open the toggles before reaching limit fields or "View on map" (research section 9).
- **Backend**: No change, so no new backend tests. The full backend suite still runs before the Pull Request.

**Target Platform**: Current evergreen desktop and mobile browsers. `:has()` needs Chrome or Edge 105, Safari 15.4 or Firefox 121.

**Project Type**: Web application (ASP.NET Core API and React SPA). Only the SPA changes.

**Performance Goals**: No new requests. Toggling is instant (local state only).

**Constraints**:

- No horizontal scrolling at 1280, 1024, 768, 390 and 320 px or at 200% zoom.
- Touch targets are at least 44 × 44 px.
- Every changed component stays under about 200 lines (constitution I).
- Category defaults, ranges and checks are unchanged (spec FR-002).

**Scale/Scope**:

- 3 new components and 1 test helper.
- About 9 changed source files, 1 stylesheet and 1 UX document.
- 4 pages affected: Activity selection, Places and forecast, Schedule overview, My plans, plus the Home block.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
| --- | --- | --- |
| I. Code quality | Each changed component keeps one responsibility. Toggles are split into `disclosureButton.tsx`, `advancedSettings.tsx` and `nearbyPlacesList.tsx`, so `PlanActivitySettings` and `ActivityPlaces` stay small. File names are camelCase. ESLint and Prettier must pass. | Pass |
| II. Architecture | No business rule in components: the defaults and checks stay on the server and in the existing stores. No fetch in pages. No API change. | Pass |
| III. Testing | Frontend tests cover each changed screen: collapsed, expanded and error states, the existing loading, empty and server-error states, and keyboard and screen reader names. No protected operation is added or changed, so no new authorization test is needed; the existing ones still run. Changed tests are only adapted, never weakened (research section 9). | Pass |
| IV. Security | No server, authorization or input change. Plan names remain plain text. | Pass |
| V. Version control | Branch `018-ui-polish` from an updated `main`. Conventional commits, one per phase. The Pull Request includes screenshots of the four screens. | Pass |
| VI. Documentation | Spec first. `docs/ux-design.md` is updated in the same Pull Request (spec FR-015). The README is unchanged because setup is the same. | Pass |
| VII. AI-assisted development | Approved spec, this plan and tasks before code. An AI review is recorded in the Pull Request. | Pass |
| VIII. Simplicity | No new package, store, route flag or layout system. One shared toggle for two uses. The wider page is limited to My plans by one class. | Pass |
| Accessibility constraint | Toggles are real buttons with `aria-expanded`, and their names start with the visible text. Errors are never hidden: Advanced settings is forced open while a limit has an error. | Pass |

**Post-design re-check (after Phase 1)**: Still passes. The design adds no data, endpoint or dependency, and `docs/ux-design.md` section 8 (no horizontal scrolling, cards on narrow screens) is kept.

## Project Structure

### Documentation (this feature)

```text
specs/018-ui-polish/
├── spec.md
├── plan.md              # This file
├── research.md          # Phase 0 decisions
├── data-model.md        # No data change; the UI state the feature adds
├── quickstart.md        # Manual checks at 1280, 1024, 768, 390 and 320 px
├── contracts/
│   └── ui-contract.md   # Names, roles and states of the new and changed controls
├── checklists/
│   └── requirements.md
└── tasks.md             # Created by /speckit-tasks
```

### Source Code (repository root)

```text
frontend/src/
├── components/
│   ├── disclosureButton.tsx      # NEW: toggle button with arrow, aria-expanded/controls, "<text>, <name>" name
│   ├── advancedSettings.tsx      # NEW: "Advanced settings" toggle + WeatherLimitFields, forced open on a limit error
│   ├── nearbyPlacesList.tsx      # NEW: "Places (N)" heading toggle, hint text, places list while open
│   ├── planActivitySettings.tsx  # CHANGED: uses AdvancedSettings instead of WeatherLimitFields directly
│   ├── activityPlaces.tsx        # CHANGED: loaded places render NearbyPlacesList; new activityId prop
│   ├── planActivitiesSummary.tsx # CHANGED: passes activityId to ActivityPlaces
│   ├── savedPlanList.tsx         # CHANGED: class saved-plan-list, Open as row-action, .row-actions wrapper
│   └── weatherLimitFields.tsx    # unchanged (also used by the admin category form)
├── pages/
│   ├── PlacesAndForecastPage.tsx # CHANGED: step-actions row
│   ├── ScheduleOverviewPage.tsx  # CHANGED: "Back to My plans" after a save; step-actions row
│   └── MyPlansPage.tsx           # CHANGED: wide-page wrapper
├── styles.css                    # CHANGED: link-button, disclosure, step-actions, row-actions, saved-plan-list, wide-page
└── tests/
    ├── planToggles.ts            # NEW helper: openAdvancedSettings(name), openPlaces(name)
    ├── ActivitySelectionPage.test.tsx, PlacesAndForecastPage.test.tsx, ScheduleOverviewPage.test.tsx,
    ├── MyPlansPage.test.tsx, HomePage.test.tsx, responsive.test.tsx, keyboard.test.tsx,
    └── accessibility.test.tsx    # CHANGED as listed under Testing

docs/ux-design.md                 # CHANGED: Screens 5 to 8, Form 4, section 8 My plans rows
```

**Structure Decision**: The existing web application layout. Only `frontend/src/` and `docs/` change. The backend is untouched.

## Implementation phases (for /speckit-tasks)

Each phase ends with lint, tests and a stop for review.

1. **Shared toggle**: `DisclosureButton`, the `link-button` and toggle styles, and the `planToggles.ts` test helper.
2. **Advanced settings (User Story 1)**: `AdvancedSettings`, `PlanActivitySettings`, and the tests that touch limit fields.
3. **Places toggle and button gap (User Story 2, spec FR-009)**: `NearbyPlacesList`, `ActivityPlaces`, `step-actions`, and the Places and forecast tests.
4. **Back to My plans (User Story 3)**: `ScheduleOverviewPage` and its tests.
5. **My plans layout (User Story 4)**: `SavedPlanList`, `MyPlansPage`, the CSS, and the My plans, Home and responsive tests.
6. **Docs and verification**: `docs/ux-design.md`, the full frontend lint, test and build, the backend build and test, and the quickstart at every width.

## Complexity Tracking

No constitution violations. Nothing to justify.
