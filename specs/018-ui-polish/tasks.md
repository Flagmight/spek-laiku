# Tasks: UI Polish

**Input**: Design documents from `specs/018-ui-polish/`

**Prerequisites**: plan.md ✓, spec.md ✓, research.md ✓, data-model.md ✓, contracts/ui-contract.md ✓, quickstart.md ✓

**Tests**: Required. Constitution III makes automated frontend tests mandatory for every changed screen. The feature changes no backend code, so it adds no backend tests, but the full backend suite still runs. Each story phase includes its tests.

**Organization**:

- **Phase 1**: setup and baseline.
- **Phase 2**: the shared toggle button, its styles and the test helper. After it, the app behaves exactly as before.
- **Phases 3 to 6**: one per user story, in spec order:
  - US1, Advanced settings (P1);
  - US2, the places toggle and the button gap (P1);
  - US3, Back to My plans (P2);
  - US4, My plans layout (P2).
- **Phase 7**: docs, verification, review and the Pull Request.

Each phase ends at a reviewable checkpoint. Stop after each phase for a diff review. Commit and push only on request.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on other incomplete tasks in this phase).
- **[Story]**: The user story the task belongs to ([US1] to [US4]).

## Shared test notes

- **Helpers**: Tests use `routeFetch` (handlers keyed `"METHOD /path"`), `jsonResponse`, `signedInUser()`, `renderApp(path)` and `renderAppWithLocation(path)` from `frontend/src/tests/renderApp.tsx`. `routeFetch` fails a test on any request without a handler.
- **Existing step fixtures**: `planCategories.ts` (`openCategories`), `placesStep.ts` (`placesStepRoutes`, `acceptKayakingAndMuseum`), `placesFixtures.ts`, `forecastFixtures.ts` and `savedPlansFixtures.ts` (`savedPlanRoutes`, `savedPlanSummaries`, `longPlanName`).
- **CSS tests**: jsdom does no layout. `responsive.test.tsx` reads `styles.css?inline` as text and checks rules with regular expressions. Checks for rules inside a media query slice the text from that `@media` line, as the existing "from 40em wide" test does.
- **Adapting existing tests**: When a test typed into a weather limit or read a place, it now opens the toggle first with the Phase 2 helper. The assertion itself stays the same, and the test gains no `skip`, no removed `expect` and no looser matcher (constitution III).
- **Vitest cold start**: The first `npm test` of a session may fail with "Failed to start forks worker". Re-run it once before investigating.

---

## Phase 1: Setup

**Purpose**: Branch ready, baseline green.

- [x] T001 Confirm the branch `018-ui-polish` is based on the current `origin/main`:
  - Run `git fetch`, `git log origin/main..HEAD` and `git log HEAD..origin/main`. Both logs should be empty unless the user asked for the spec files to be committed.
  - Check that `git status` shows only `specs/018-ui-polish/`.
  - Record the result here.
  - Result (2026-11-30): both logs are empty, and HEAD and `origin/main` are both at `2016e2b` (PR #22). `git status` shows only the untracked `specs/018-ui-polish/`.
- [x] T002 Run the baseline checks one at a time in the foreground and confirm they all pass before any code changes. Record the counts here for T031:
  - From the repository root: `dotnet build SpekLaiku.slnx`, `dotnet test SpekLaiku.slnx` and `dotnet format SpekLaiku.slnx --verify-no-changes`.
  - From `frontend/`: `npm run lint`, `npm run format:check`, `npm test` and `npm run build`.
  - Result (2026-11-30), each step run on its own in the foreground, all passing:
    - **Backend**: build with 0 warnings and 0 errors; **829 unit** and **527 integration** tests; `dotnet format --verify-no-changes` clean.
    - **Frontend**: lint clean; `format:check` clean; **99 files** and **1480 tests**; build clean. Vitest printed one "Timeout terminating forks worker" note for `responsive.test.tsx` after the run; every test passed and the exit code was 0.

**Checkpoint**: The branch is current and all checks are green.

---

## Phase 2: Foundational (shared toggle button)

**Purpose**: The one toggle that US1 and US2 both use (research section 2). It is not used anywhere yet.

- [x] T003 Create `frontend/src/components/disclosureButton.tsx`, exporting `DisclosureButton`:
  - **Props**: `expanded: boolean`, `controls: string` (the controlled element's id), `text: string` (the visible text, for example "Advanced settings" or "Places (5)"), `name: string` (the activity's shown name), `className?: string` and `onToggle: () => void`.
  - **Markup**: `<button type="button" className={className} aria-expanded={expanded} aria-controls={controls} aria-label={`${text}, ${name}`} onClick={onToggle}>`, holding `<span aria-hidden="true" className="disclosure-arrow">{expanded ? "▾" : "▸"}</span>` and then the visible text.
  - **Comment**: one short comment saying the name starts with the visible text for voice control users, as `ActivityForecast` does.
  - **Size**: keep the file under about 40 lines.
- [x] T004 [P] Add the toggle styles to `frontend/src/styles.css`, next to the forecast details button rules:
  - `button.link-button`: no border, transparent background, colour `#1d4ed8`, underlined, `padding: 0`, `min-height: 44px`, `min-width: 44px`, `width: auto` at every width, `text-align: left`, `font: inherit`. Its hover and focus keep the existing `:focus-visible` outline.
    - **Specificity**: use the selector `button.link-button` and place it after the `.activity-selection-layout button { width: 100% }` rule (about line 500). Otherwise that rule wins on phones and stretches the toggle to full width (analysis C4).
    - **Test**: T019 checks that the selector is `button.link-button`.
  - `.disclosure-arrow`: `display: inline-block; width: 1.25em;`.
  - `.places-toggle`: the same as `.link-button`, but with `font-weight: 700` and `font-size: inherit`, so it reads as the h3 it sits in.
- [x] T005 [P] Create the test helper `frontend/src/tests/planToggles.ts`. It exports:
  - `openAdvancedSettings(user, activityName)`: clicks the button named `` `Advanced settings, ${activityName}` `` and returns it.
  - `openPlaces(user, activityName)`: finds the button named `` new RegExp(`^Places \\(\\d+\\), ${escaped}$`) ``, where `escaped = activityName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")`. It clicks the button and returns it.

  Both take the `userEvent` instance the test already has.
  - Done differently (2026-11-30): the functions are `openAdvancedSettings(activityName, user?)` and `openPlaces(activityName, user?)`. The user argument is optional: without it the helper clicks with `fireEvent`, because many existing tests use it. Opening a toggle that is already open does nothing, so a test can call it again.
- [x] T006 [P] Create `frontend/src/tests/disclosureButton.test.tsx`. Render `DisclosureButton` alone and check:
  - its name is "Advanced settings, Cycling 2", and the arrow is not part of the name;
  - `aria-expanded` follows `expanded`;
  - `aria-controls` equals `controls`;
  - Enter, Space and a click each call `onToggle` once.
- [x] T007 Run `npm run lint`, `npm test` and `npm run build` from `frontend/`. All must pass with the baseline count plus T006's tests.
  - Result (2026-11-30): lint, Prettier and build clean. `disclosureButton.test.tsx` (5 new tests) and `responsive.test.tsx` (which reads `styles.css`) pass, 76 tests in all. Nothing else changed, because the component is not used yet; the full suite runs at the end of Phase 3, which changes the existing screens.

**Checkpoint**: The new component is tested and unused, and the app is unchanged. Stop for review.

---

## Phase 3: User Story 1 - Activity settings show the essentials first (Priority: P1) 🎯 MVP

**Goal**: An outdoor activity's four weather limits sit in a collapsed "Advanced settings" section between "Requires daylight" and "Remove". Untouched values are sent as before. A limit error opens the section (spec FR-001 to FR-005).

**Independent Test**: Add Cycling and see only Duration, Requires daylight, "Advanced settings" and Remove. Select Continue without opening it: the request body has the category defaults, and step 3 shows "Wind up to 10 m/s · Rain up to 1 mm/h · 5 to 32 °C".

### Implementation for User Story 1

- [x] T008 [US1] Create `frontend/src/components/advancedSettings.tsx`, exporting `AdvancedSettings`:
  - **Props**: the same `idPrefix`, `values`, `errors` and `onChange` as `WeatherLimitFields`, plus `name: string` (the shown activity name).
  - **State**: `const [open, setOpen] = useState(false)`.
  - **Forced open**: `const hasLimitError = Boolean(errors.maxWindMs || errors.maxRainMmPerHour || errors.minTemperatureC || errors.maxTemperatureC)` and `const shown = open || hasLimitError`. Do not use `Object.values`, so only the four limit keys count.
  - **Markup**:
    ```
    <div className="form-field advanced-settings">
      <DisclosureButton className="link-button" text="Advanced settings" name={name}
        expanded={shown} controls={`${idPrefix}-advanced`} onToggle={() => setOpen(!open)} />
      <div id={`${idPrefix}-advanced`}>
        {shown && <WeatherLimitFields ... />}
      </div>
    </div>
    ```
  - **Comment**: a short comment citing spec FR-004 and research section 4. A section with a limit error stays open, so the first-error focus and the error summary links find the field.
- [x] T009 [US1] In `frontend/src/components/planActivitySettings.tsx`, replace the `WeatherLimitFields` element with `AdvancedSettings`:
  - Keep it inside `activity.type === "Outdoor"`, in the same place after the "Requires daylight" block, with the same `idPrefix`, `values`, `errors` and `onChange`, and pass `name={shownName}`.
  - Remove the now-unused `WeatherLimitFields` import, but keep the `WeatherLimitValues` type import.
  - Update the component comment to mention Advanced settings (feature 018 FR-001).
  - Do not change `weatherLimitFields.tsx`, which the admin category form also uses.

### Tests for User Story 1

- [x] T010 [US1] Adapt the existing tests that type into or read a limit field, so they open the section first with `openAdvancedSettings`:
  - `frontend/src/tests/ActivitySelectionPage.test.tsx` (about 18 lines);
  - `frontend/src/tests/keyboard.test.tsx` (about 9);
  - `frontend/src/tests/accessibility.test.tsx` (about 8).

  In `keyboard.test.tsx` and `accessibility.test.tsx`, a test that walks the tab order of an activity now expects "Advanced settings, <name>" between "Requires daylight" and "Remove". With the section open, the four fields come after it. Keep every existing assertion.
  - Result (2026-11-30): 19 tests failed after T009, all because a limit field was no longer on the page. Each now opens the section first:
    - **`ActivitySelectionPage.test.tsx`**: the `replaceText` helper opens it for any limit label, and three other tests open it before reading the limits.
    - **`keyboard.test.tsx`**: the documented tab order includes "Advanced settings, Kayaking" before the four limits. The keyboard-only flow now opens Advanced settings with Enter and checks that focus reaches Max wind, which is stronger than before.
    - **`accessibility.test.tsx`**: the label test opens it first.

    No assertion was removed or loosened.
- [x] T011 [US1] Add new tests in `frontend/src/tests/ActivitySelectionPage.test.tsx`, in a `describe("Advanced settings (feature 018)")`:
  1. Adding Cycling shows "Duration (h)", "Requires daylight", the button "Advanced settings, Cycling" with `aria-expanded="false"`, and "Remove Cycling". `queryByLabelText("Max wind (m/s)")` is null.
  2. Opening shows the four fields with the category's default values and hints ("0 to 30", "0 to 20", "-30 to 45" twice) and sets `aria-expanded="true"`. The button's `aria-controls` points at the element that contains the fields.
  3. After typing "12" into Max wind, closing hides the fields, and reopening shows "12".
  4. An Indoor activity (Museum) has no "Advanced settings" button.
  5. Continue without opening sends a request whose body equals the one sent before this feature for the same activity, with the category defaults (capture the body in the `routeFetch` handler).
  6. A server answer with a `maxWindMs` error on Cycling: the section is open, the "Error: …" message is next to Max wind, focus is on Max wind, and the error summary link targets its id. Selecting the toggle while the error is shown keeps the fields visible.
  7. Two Cycling activities ("Cycling" and "Cycling 2") each have their own toggle, and opening one leaves the other closed.
  8. Back from step 3 to step 2 shows the section collapsed again, and the typed value is kept when it is reopened.
  - Result (2026-11-30): 10 tests, covering all 8 scenarios, plus two more:
    - **Order**: the toggle comes after "Requires daylight" and before "Remove".
    - **Scenario 6 split in two**: the error summary appears only with two or more errors (`errorSummary.tsx`). One test has a single `maxWindMs` error: the section opens, focus lands on Max wind, and the toggle cannot hide it. The other has a duration error and a rain error: the summary link reaches Max rain in a section that was closed.
    - **Scenario 7**: the two copies are named "Cycling 1" and "Cycling 2", as the page numbers them.
    - **Scenario 8**: tested by going back to step 1 and returning, the route that renders step 2 again.
    - **Focus timing**: the first-error focus reached a field that opened in the same render, so research section 4's fallback (`requestAnimationFrame`) was not needed.
- [x] T012 [US1] Run `npm run lint`, `npm test` and `npm run build` from `frontend/`. All must pass.
  - Result (2026-11-30): lint, `format:check` and build clean; **100 files, 1495 tests** pass (1480 + 5 from T006 + 10 from T011).

**Checkpoint**: User Story 1 is done and independently testable. Stop for review.

---

## Phase 4: User Story 2 - Places are explained and do not crowd step 3 (Priority: P1)

**Goal**: Each activity's places are behind a "Places (N)" heading toggle with a hint sentence. The summary line, forecast result and "Show forecast details" always show. "Generate schedule" and "Back" have an 8 px gap (spec FR-006 to FR-009).

**Independent Test**: On step 3 with Kayaking's places, Kayaking shows "Places (N), Kayaking" collapsed, the hint, its summary line and "Show forecast details", with no "View on map" links. Opening the toggle shows the list as before.

### Implementation for User Story 2

- [x] T013 [US2] Create `frontend/src/components/nearbyPlacesList.tsx`, exporting `NearbyPlacesList`:
  - **Props**: `places: NearbyPlace[]` (at least one), `activityName: string` and `listId: string`.
  - **State**: `const [open, setOpen] = useState(false)`.
  - **Markup**:
    ```
    <h3><DisclosureButton className="places-toggle" text={`Places (${places.length})`}
      name={activityName} expanded={open} controls={listId} onToggle={() => setOpen(!open)} /></h3>
    <p className="places-hint">Places near your location where you can do this activity, nearest first.</p>
    <div id={listId}>
      {open && <ul className="places-list">…the existing PlaceListItem map with its key comment…</ul>}
    </div>
    ```
  - **Comment**: one short comment citing spec FR-006 and research section 5. It is mounted only when places exist, so it starts collapsed, also after a Retry.
- [x] T014 [US2] In `frontend/src/components/activityPlaces.tsx`:
  - Change the `places.length > 0` branch to render `<NearbyPlacesList places={places} activityName={activityName} listId={…} />`.
  - Add an `activityId: string` prop, passed as `activity.id` from `frontend/src/components/planActivitiesSummary.tsx`, and use `listId={`places-${activityId}`}`.
  - The loading, unavailable and no-place branches keep `<h3>Places</h3>` and their content unchanged.
  - Remove the now-unused `PlaceListItem` import.
  - Update the comment to mention the toggle (feature 018).
- [x] T015 [P] [US2] In `frontend/src/pages/PlacesAndForecastPage.tsx`, add `className="step-actions"` to the `<p>` that holds "Generate schedule" and "Back". In `frontend/src/styles.css`, add these rules:
  - `.step-actions { display: flex; flex-direction: column; gap: 8px; }`;
  - inside the existing `@media (min-width: 40em)` block, `.step-actions { flex-direction: row; flex-wrap: wrap; align-items: center; }`.

  This is a small phone layout change (analysis C3). Today the two are inline at every width, because only `form button` is full width on phones and this row is not in a form. Now they become full width and stacked on phones, as `docs/ux-design.md` section 8 requires ("Buttons: Full width, stacked"), and stay sized to their text from 40em.
  - Done with one addition (2026-11-30): `.step-actions .button-link { justify-content: center; }`, so the stretched Back link centres its text on phones like the button above it.
- [x] T016 [US2] After T015, in `frontend/src/styles.css`, add `.places-hint { margin-top: 0; }`, so the hint sits under its heading. Nothing else. It is not [P], because T015 edits the same file.

### Tests for User Story 2

- [x] T017 [US2] Adapt the existing tests that read places or "View on map", so they open the toggle first with `openPlaces`:
  - `frontend/src/tests/PlacesAndForecastPage.test.tsx`;
  - `frontend/src/tests/keyboard.test.tsx`;
  - `frontend/src/tests/accessibility.test.tsx`;
  - `frontend/src/tests/responsive.test.tsx`.

  Tests that assert there are *no* place links (no-place, unavailable) stay as they are. A tab-order test now expects "Places (N), <name>" where the first "View on map" was, with the links after it when open. Keep every existing assertion.
  - Result (2026-11-30): 12 tests failed after T014. Each now opens the toggle first, and no assertion was removed or loosened.
    - **`PlacesAndForecastPage.test.tsx`**:
      - The `placesList` helper opens the toggle with `fireEvent` and returns the list it controls.
      - Three tests that read place names from an activity's text call `openPlaces`.
      - The indoor test's "only level 3 heading" check now expects "▸Places (2)" instead of "Places".
    - **`keyboard.test.tsx`**:
      - The step's documented order includes each "Places (N)" toggle before its map links.
      - The page-order test now reaches the closed toggle first, checks that no map link is there, and opens it with Enter. This is stronger than before.
    - **`accessibility.test.tsx`**:
      - The heading test now checks that Kayaking's level 3 heading holds the closed "Places (2), Kayaking" button, and that Museum's (no place) is the plain "Places".
      - The map-link name test opens the toggle first.
    - **`responsive.test.tsx`**: the map-link target test opens the toggle first.
- [x] T018 [US2] Add new tests in `frontend/src/tests/PlacesAndForecastPage.test.tsx`, in a `describe("Places toggle (feature 018)")`:
  1. An activity with places shows a level-3 heading that contains the button "Places (N), <name>" with `aria-expanded="false"`, the hint text, the activity summary line, the forecast result and "Show forecast details, <name>", and no "View on map" link in that activity's section.
  2. Opening sets `aria-expanded="true"`, the arrow text changes to "▾", and the places list shows the same names, distance text and links as before. Closing hides them again.
  3. One place gives "Places (1), <name>".
  4. The no-place, unavailable and "Getting nearby places…" states show the heading "Places" and no toggle button.
  5. With two activities with places, opening the first and then removing the second keeps the first open.
  6. The row with "Generate schedule" and "Back" has the class `step-actions`.
  - Result (2026-11-30): 7 tests:
    - **Scenario 4**: covered by two new tests, for no place and unavailable. The "Getting nearby places…" state with the plain "Places" heading was already covered by the existing Retry test (its `placesAreas` helper finds headings named exactly "Places"), so it is not repeated.
    - **Scenario 5**: built with Cycling (with places) and Museum (no place), because only an activity without a place can be removed on step 3.
- [x] T019 [US2] Add to `frontend/src/tests/responsive.test.tsx`:
  - `.step-actions` has `gap: 8px` and `flex-direction: column` outside the media query, and `flex-direction: row` inside `@media (min-width: 40em)`;
  - `button.link-button` and `.places-toggle` have `min-height: 44px`;
  - the `button.link-button` rule comes after `.activity-selection-layout button` in the stylesheet.
- [x] T020 [US2] Run `npm run lint`, `npm test` and `npm run build` from `frontend/`. All must pass.
  - Result (2026-11-30): lint, `format:check` and build are clean. **100 files and 1506 tests** pass: 1495, plus 7 from T018 and 4 from T019.

**Checkpoint**: User Stories 1 and 2 work. Stop for review.

---

## Phase 5: User Story 3 - A sensible way out after saving (Priority: P2)

**Goal**: After a successful save on Schedule overview, the bottom link reads "Back to My plans" and opens `/plans`. Otherwise it stays "Back" to step 3 (spec FR-010).

**Independent Test**: Generate and save a plan; "Back to My plans" opens My plans with the plan listed.

### Implementation for User Story 3

- [x] T021 [US3] In `frontend/src/pages/ScheduleOverviewPage.tsx`:
  - Add `const saved = useSavePlanStore((state) => state.status === "saved")`.
  - Give the bottom `<p>` the class `step-actions`.
  - Render `<Link to={saved ? "/plans" : "/plan/places"} className="button-link">{saved ? "Back to My plans" : "Back"}</Link>`.
  - Add one comment citing feature 018 FR-010 and research section 7: "saved" is set only by a successful save in this visit.
  - Keep the file under about 200 lines.

### Tests for User Story 3

- [x] T022 [US3] Add tests in `frontend/src/tests/ScheduleOverviewPage.test.tsx`, in a `describe("Back after saving (feature 018)")`. Reuse the existing save-plan setup of that file and use `renderAppWithLocation`:
  1. Before saving, the link "Back" goes to `/plan/places`.
  2. After "✓ Success: Plan saved.", there is no link named exactly "Back". The link "Back to My plans" goes to `/plans`, and My plans lists the saved plan (`GET /api/plans` handler).
  3. When saving changes to a saved plan (the feature 011 edit flow, "✓ Success: Changes saved."), the link is "Back to My plans".
  4. When the save fails with a server error, the link stays "Back" to `/plan/places`.
  - Done differently (2026-11-30): the save flow and its routes are tested in `frontend/src/tests/savePlanSection.test.tsx`, not `ScheduleOverviewPage.test.tsx`, so the four tests are there, in `describe("Back after saving (feature 018)")`. The first test also checks the `step-actions` class on the link's row. The existing "goes Back to places and forecast" navigation test still passes unchanged.
- [x] T023 [US3] Run `npm run lint`, `npm test` and `npm run build` from `frontend/`. All must pass.
  - Result (2026-11-30): lint, `format:check` and build clean; **100 files, 1510 tests** pass (1506 + 4 from T022).

**Checkpoint**: User Stories 1 to 3 work. Stop for review.

---

## Phase 6: User Story 4 - My plans is easy to read and act on (Priority: P2)

**Goal**: Open is a button-styled link on My plans and on Home. From 1024 px, My plans uses a 60rem page and a fixed-column table that wraps only between words, with the actions on one line; below that it uses cards. The Home block keeps its current layout apart from the Open button. The User accounts table is unchanged (spec FR-011 to FR-013, research section 8).

**Independent Test**: My plans with "EditMuseum" in Klaipėda: the table rules give fixed columns, `break-word` cells and an unwrapped row of three buttons from 64em inside `.wide-page`, and Open has the class `row-action`.

### Implementation for User Story 4

- [x] T024 [US4] In `frontend/src/components/savedPlanList.tsx`:
  - The `<table>` class becomes `"saved-plans saved-plan-list"`, on My plans and Home alike.
  - The last cell holds `<div className="row-actions">`, which contains the Open `Link` with `className="row-action"` (keep its `to` and `aria-label`) followed by `{actions?.(plan)}`.
  - Update the comment: Open looks like the row buttons, and the list's own classes leave the User accounts table alone (feature 018 FR-011, research section 8).
- [x] T025 [US4] In `frontend/src/pages/MyPlansPage.tsx`, wrap the page's returned content (heading included, every state) in `<div className="wide-page">`. Add a one-line comment saying it widens the page from 1024 px (feature 018, research section 8). Keep the file under about 200 lines.
- [x] T026 [US4] In `frontend/src/styles.css`. Every new selector targets `.saved-plan-list`, `.row-actions`, `.row-action` or `.wide-page`. Do not change any rule for `.accounts`, `.plan-overview` or `.forecast-hours`.
  - **All widths**:
    - `main a.row-action`: padding `8px 16px`, `border: 1px solid #1d4ed8`, `border-radius: 4px`, background `#ffffff`, colour `#1d4ed8`, `text-decoration: none`, `justify-content: center`. It keeps the 44 × 44 px minimum from `main a`.
    - `.row-actions`: `display: flex; flex-wrap: wrap; gap: 8px; align-items: center;`.
    - `.saved-plans td .row-actions button`: `margin: 0`, replacing the 4px margins inside the new wrapper.
  - **Home is not changed further**: the Home block keeps its existing 40em table and `overflow-wrap: anywhere` cells. It has only 38rem of content width, too little for fixed columns (analysis C1).
  - **Cards on My plans until 1024 px**: Below `64em`, `.wide-page .saved-plan-list` keeps the card rules. Do this the simplest way that keeps one source of truth:
    - preferred: inside a new `@media (min-width: 40em) and (max-width: 63.99em)` block, put the same card `display: block` rules for `.wide-page .saved-plan-list` and its parts, and `display: inline` for `.wide-page .cell-label`;
    - alternatively, restrict the 40em table rules with `:not(.wide-page *)`, if the selector stays readable.

    Record which one was used.
    - Used (2026-11-30): the preferred option. The new `@media (min-width: 40em) and (max-width: 63.99em)` block repeats the card rules for `.wide-page .saved-plan-list`, and `.wide-page .cell-label` is set back to `display: inline`.
  - **New `@media (min-width: 64em)` block**:
    - `body:has(.wide-page) main, body:has(.wide-page) nav ul, body:has(.wide-page) .success-banner { max-width: 60rem; }`, which leaves 58rem of content;
    - `.wide-page .saved-plan-list { table-layout: fixed; width: 100%; }`;
    - `.wide-page .saved-plan-list th, .wide-page .saved-plan-list td { overflow-wrap: break-word; }`;
    - column widths through `:nth-child` on the header cells: Location `9rem`, Dates `7rem`, Saved `12rem`, actions `19rem`, and the plan name takes the rest (about 11rem). The actions need about 290 px: Open, Duplicate and Delete with 16 px padding, two 8 px gaps and the cell padding (analysis C2);
    - `.wide-page .saved-plan-list .row-actions { flex-wrap: nowrap; }`. (Removed after the code review, T033: the actions keep wrapping, and fit on one line in 19rem at normal text settings.)
  - **Comment**: one comment above the new rules explaining the 60rem page and the fixed columns (feature 018 FR-012, FR-013).
  - Result (2026-11-30): done as listed. The column widths include the cell padding, because the stylesheet sets `box-sizing: border-box` on everything. Each new block has its own comment.

### Tests for User Story 4

- [x] T027 [US4] Adapt the existing tests if needed:
  - **Unchanged**: tests that find Open by role `link` and name "Open <plan>", and the 320 px card tests in `frontend/src/tests/responsive.test.tsx` ("shows My plans as cards …", "keeps My plans' row actions 44 × 44 px …"), must still pass unchanged.
  - **Allowed update**: the existing check `.plan-overview td, .saved-plans td { … overflow-wrap: anywhere }` stays as it is. If its grouped selector has to change, update the regular expression and keep the `anywhere` assertion.
  - Result (2026-11-30): nothing to adapt. After T024 to T026, the My plans, Home, responsive, keyboard, accessibility and plan-action tests (249) passed unchanged. The existing `anywhere` check was not touched.
- [x] T028 [US4] Add new tests:
  - **`frontend/src/tests/MyPlansPage.test.tsx`**:
    - each row's Open link has the class `row-action` and sits in the same `.row-actions` element as "Duplicate <plan>" and "Delete <plan>", in that order;
    - Open still navigates to `/plans/<id>`;
    - the page heading "My plans" is inside an element with the class `wide-page` (loaded, empty, loading and error states).
  - **`frontend/src/tests/HomePage.test.tsx`**: the saved plans block's Open link has the class `row-action`, and the block is not inside `.wide-page`.
  - **`frontend/src/tests/responsive.test.tsx`**, in a `describe("My plans layout (feature 018)")`, using the stylesheet text:
    - in the 64em block, `.wide-page .saved-plan-list` has `table-layout: fixed` and `break-word` cells, the actions column is `19rem`, and `.wide-page .saved-plan-list .row-actions` has `flex-wrap: nowrap`;
    - outside `.wide-page`, no rule sets `table-layout: fixed` on `.saved-plan-list` (Home keeps its layout);
    - `.row-actions` has `gap: 8px`;
    - `main a.row-action` has a `1px solid #1d4ed8` border;
    - the 64em block widens `body:has(.wide-page) main` and `nav ul` to `60rem`;
    - between 40em and 64em, `.wide-page .saved-plan-list` is `display: block`;
    - no new rule mentions `.accounts`.
  - **User accounts check**: an existing User accounts test, or one new test in the User accounts page test file, confirms the accounts table does not have the class `saved-plan-list`.
  - Result (2026-11-30): 12 tests in all.
    - **My plans**: 5. One checks the Open class, its link and the order Open, Duplicate, Delete in each row. Four check the `wide-page` wrapper, one per state.
    - **Home**: 1, for the Open class and that the block is not inside `.wide-page`.
    - **User accounts**: 1, in `UserAccountsPage.test.tsx`: no `saved-plan-list`, no `.row-actions`, not in `.wide-page`.
    - **Responsive**: 5. One reads Open's computed border, colours and 44 × 44 px target and the flex row with its 8 px gap. Four read the rules of the 64em and 40–64em blocks, and check that no rule outside `.wide-page` makes the list fixed and that no new rule names `.accounts`.
- [x] T029 [US4] Run `npm run lint`, `npm test` and `npm run build` from `frontend/`. All must pass.
  - Result (2026-11-30): lint, `format:check` and build are clean. **100 files and 1522 tests** pass: 1510, plus 12 from T028.

**Checkpoint**: All four user stories work. Stop for review.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, full verification, review and the Pull Request. No new behaviour.

- [x] T030 [P] Update `docs/ux-design.md` (spec FR-015). Change nothing else.
  - **Screen 5 / Form 4**: the weather limits are under a collapsed "Advanced settings" toggle below "Requires daylight". Untouched limits keep the category defaults. A limit error opens the section.
  - **Screen 6** and the Places and Forecast row of section 8: each activity's places are behind a "Places (N)" toggle with the hint sentence; buttons have an 8 px gap.
  - **Screen 7**: after a successful save, the bottom link is "Back to My plans".
  - **Screen 8** and the My Plans row of section 8: Open, Duplicate and Delete are matching buttons on one line. From 1024 px the page is wider and the table wraps only between words; below that, cards.

  Check `README.md` for any statement these changes make wrong (for example a description of the activity settings), and correct only that. Record the result here.
  - Result (2026-11-30):
    - **`docs/ux-design.md`**: Screens 5 to 8 are wireframe images, so each gets a short "*Feature 018:*" note under its image instead. Form 4 gets a note below its table. Section 8's Places and Forecast and My Plans rows describe the toggle, the stacked buttons with their gap, and the 1024 px table and cards.
    - **`README.md`**: four statements were made wrong by this feature, and only those were changed:
      - Activity selection "Settings" now names Advanced settings.
      - Places and forecast "Each activity" now names the "Places (N)" toggle.
      - "Saving" now names "Back to My plans".
      - "My plans" now gives the 1024 px table, the cards and the three buttons.
    - **`docs/architecture.md`**: the feature table gains the 018 row (NFR-004, NFR-011; depends on 005, 007, 008, 010), as each earlier feature added its own.
- [x] T031 Run the full checks one at a time in the foreground and record the counts against T002:
  - From the repository root: `dotnet build SpekLaiku.slnx`, `dotnet test SpekLaiku.slnx` and `dotnet format SpekLaiku.slnx --verify-no-changes`. The backend counts must equal T002's.
  - From `frontend/`: `npm run lint`, `npm run format:check`, `npm test` and `npm run build`.
  - Result (2026-11-30, before T033), each step run on its own in the foreground:
    - **Backend**: build with 0 warnings and 0 errors. **829 unit** and **527 integration** tests, equal to T002. `dotnet format --verify-no-changes` is clean.
    - **Frontend**: the T029 run (lint, `format:check` and build clean; **100 files and 1522 tests**, against 99 files and 1480 tests at T002) is the result for the same frontend files. Only `README.md` and `docs/` changed after it.
- [x] T032 Review `git diff main...HEAD` and confirm, recording the result here:
  - **Files**: only the files in plan.md "Source Code" plus the spec files changed.
  - **Untouched areas**: nothing under `backend/`, no `package.json` or lock file, no migration.
  - **Leftovers**: no debug code, `.only(`, commented-out code or temporary file.
  - **Sizes**: the new components and the changed components and pages are each under about 200 lines.
  - **Tests**: no existing test was skipped, deleted or loosened (compare the T010, T017 and T027 changes).
  - Result (2026-11-30): 33 files changed against `main`.
    - **Files**: the production files are the ones in plan.md "Source Code". Two test files outside its list were changed, as recorded in their tasks: `savePlanSection.test.tsx` (T022) and `UserAccountsPage.test.tsx` (T028). The rest are `README.md`, `docs/architecture.md`, `docs/ux-design.md` and this feature's spec files.
    - **Untouched areas**: nothing under `backend/`, no `package.json` or lock file, no migration.
    - **Leftovers**: no `console.`, `debugger`, `.only(`, `.skip`, `TODO` or `FIXME` in the added lines, and no temporary file.
    - **Sizes**: `disclosureButton.tsx` 39, `advancedSettings.tsx` 59, `nearbyPlacesList.tsx` 54, `activityPlaces.tsx` 77, `planActivitySettings.tsx` 106, `planActivitiesSummary.tsx` 114, `savedPlanList.tsx` 66, `MyPlansPage.tsx` 139, `PlacesAndForecastPage.tsx` 108, `ScheduleOverviewPage.tsx` 169.
    - **Tests**: nothing was skipped or deleted. Only two `expect(` lines were removed in the test diff, and each was replaced by an equal or stronger check: Places' "Plan activities" text now opens the toggle and then checks the same text, and the accessibility heading check now checks both headings and the toggle's state.
- [x] T033 Run a separate AI-assisted review of the branch with `/code-review`. Record the tool, the important findings, the changes made, and the findings not applied with a short reason, for the Pull Request (constitution VII). Apply the accepted fixes, each with a test where it changes behaviour, then run T031 again.
  - Result (2026-11-30). Tool: Claude Code `/code-review`, level high, on `main...018-ui-polish`. It found 4 issues, and all 4 were applied:
    1. **Important**: Advanced settings closed while a corrected limit was being checked. Pressing Continue clears the errors while the check runs, so a section opened only by an error closed, and the focused field unmounted.
       - **Fix**: a new limit error now also opens the section in its own state. This is adjusted during render, as React recommends, because the lint rule `react-hooks/set-state-in-effect` refuses an effect. The section therefore stays open after the error clears.
       - **Test**: "stays open while the corrected limit is checked again". It failed before the fix.
    2. **Nit**: selecting the toggle while an error held the section open flipped hidden state, so the section stayed open afterwards against the user's last action.
       - **Fix**: the toggle now flips what is shown (`setOpen(!shown)`).
       - **Test**: "closes after the error clears when the user closed it while the error was shown". It failed before the fix.
    3. **Nit**: My plans actions could spill out of the fixed 19rem column with enlarged text spacing or a smaller default font size, because they could not wrap.
       - **Fix**: the 64em `flex-wrap: nowrap` rule is removed. The actions still fit on one line in 19rem at normal settings, and otherwise wrap inside the cell (FR-013).
       - **Test**: the responsive test now checks that no `nowrap` is in the 64em block and that `.row-actions` wraps. Research section 8.4, plan.md and T026 are updated.
    4. **Nit**: the comment on `finish` in `planActivitiesForm.tsx` said every field is already on the page. It now says that a limit field appears in the render caused by the store's update, and that the Advanced settings tests check this.
  - **Checks after the fixes**: frontend lint, `format:check` and build are clean, and **100 files and 1524 tests** pass (1522 + 2). The backend is unchanged since T031: 829 unit and 527 integration tests.
- [x] T034 Walk through `specs/018-ui-polish/quickstart.md` in a browser at 1280, 1024, 768, 390 and 320 px with the app running locally. Record each manual check as passed, failed or not done, with the reason.
  - Result (2026-11-30): the developer walked through the quickstart and reported that everything works. The checks were not reported one by one.
    - **Setup**: the app was started as in the README on Windows 10:
      - the `speklaiku-pg` database container;
      - the API with `dotnet run --launch-profile https`, its connection string taken from the container's settings and passed only to that process;
      - Vite on 5173;
      - the local map data copy (`speklaiku-overpass`) as `MapData__FallbackServer`.
    - **Before the walkthrough**, through the Vite proxy: `GET /api/auth/me` 401, `GET /api/plan-activities/categories` 200, map data copy 200.
    - **Afterwards**: the API, Vite and both containers were stopped.
- [ ] T035 Capture screenshots for the Pull Request (constitution V), before and after where possible:
  - Activity selection with Advanced settings closed and open;
  - Places and forecast with the toggle closed and the button gap;
  - Schedule overview after saving;
  - My plans at 1280 px and at 390 px.

  Keep the images outside the repository.
- [x] T036 Prepare the Pull Request description for the user. It includes:
  - a link to `specs/018-ui-polish/spec.md` and the review document it comes from;
  - a summary of the five fixes;
  - the tests and checks run (T031, T034);
  - "no migration, no backend change";
  - the screenshots (T035);
  - the AI review record (T033).

  The user opens and merges the Pull Request.
  - Result (2026-11-30): the branch is pushed, and the description is given to the user with every item above. Its "Screenshots" section is left for the user to fill in, because T035 is still open.

**Checkpoint**: All checks are green, the docs are current, the review is recorded, and the screenshots and Pull Request description are ready. Ready for commit and Pull Request on request.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1** has no dependencies.
- **Phase 2** depends on Phase 1, and blocks US1 and US2 (both use `DisclosureButton`, the toggle styles and `planToggles.ts`).
- **Phase 3 (US1)** and **Phase 4 (US2)** depend on Phase 2. They touch different components; both adapt `keyboard.test.tsx` and `accessibility.test.tsx`, so do them one after the other.
- **Phase 5 (US3)** depends only on Phase 1. It reuses the `step-actions` class from T015, so do it after Phase 4, or add the class in T021 if Phase 4 is not done.
- **Phase 6 (US4)** depends only on Phase 1.
- **Phase 7** depends on every story phase.

### User Story Dependencies

- **US1**: needs Phase 2 only.
- **US2**: needs Phase 2 only.
- **US3**: independent; shares only the `.step-actions` CSS class with US2.
- **US4**: independent.

### Within Each Phase

- The component comes before the page that uses it, and both come before the tests that check them.
- Adapted existing tests come before new tests, so a failure can be traced to the change, not to the new tests.
- Each phase ends with lint, tests and build, and then a stop for review.

## Parallel Opportunities

- **Phase 2**: T004, T005 and T006 can run in parallel once T003 exists (T006 imports it).
- **Phase 4**: T015 (page class and CSS) can run alongside T013 and T014. T016 follows T015, because both edit `styles.css`.
- **Phase 7**: T030 (docs) can run alongside T031.
- **Across stories**: US3 and US4 do not depend on US1 or US2 and could be built in parallel by different people. In this project, phases run in order with a review after each.

### Parallel Example: Phase 4 (User Story 2)

```text
T013 nearbyPlacesList.tsx  →  T014 activityPlaces.tsx
T015 step-actions (PlacesAndForecastPage.tsx + styles.css)   [P]  →  T016 .places-hint style
then T017 → T018 → T019 → T020
```

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1, then Phase 2.
2. Phase 3 (Advanced settings). This is the review's first and biggest point, and it can be shown on its own.
3. Stop for review.

### Incremental Delivery

1. Advanced settings (US1).
2. Places toggle and button gap (US2).
3. Back to My plans (US3).
4. My plans layout (US4).
5. Docs, verification, review and the Pull Request.

Each step leaves the app working and the tests green.
