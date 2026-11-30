# Research: UI Polish (018)

**Date**: 2026-11-30 | **Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

Every unknown in the Technical Context is resolved below. Each section gives the decision, why, and what else was looked at.

## 1. Dependencies

- **Decision**: No new npm or NuGet package. No backend change.
- **Rationale**: Every change is markup, local component state and CSS. The existing "Show forecast details" button (`components/activityForecast.tsx`) already shows the toggle pattern the feature needs.
- **Alternatives considered**: A disclosure or accordion library. Rejected: two small toggles do not justify a dependency (constitution VIII).

## 2. One shared toggle button

- **Decision**: A new component `components/disclosureButton.tsx` renders a `<button type="button">` with `aria-expanded`, `aria-controls`, a visible text, an arrow (`▸` collapsed, `▾` expanded) in a `<span aria-hidden="true">`, and an accessible name "<visible text>, <activity name>". Both new toggles use it: "Advanced settings" (spec FR-003) and "Places (N)" (spec FR-006). Its look comes from a class the caller passes: `link-button` (blue text, underlined, no border or fill, 44 px tall) for Advanced settings, and the heading style for Places.
- **Rationale**: Both toggles need the same state reporting and naming rule as "Show forecast details": the name starts with the visible text, so voice control users can say what they see, and the activity name tells screen reader users which one it is. One component keeps that in one place (constitution I, DRY).
- **Alternatives considered**:
  - `<details>`/`<summary>`. Rejected: Advanced settings must open by itself on an error (spec FR-004), which needs state controlled by React. `<details>` also announces differently across screen readers, and its marker is hard to style the same as the forecast button.
  - Changing `ActivityForecast` to use the new component. Rejected: it is outside the review and works; it stays as is.

## 3. Where the open state lives

- **Decision**: Local `useState` in the component that owns each toggle, as `ActivityForecast` does. It is not kept in a Zustand store.
- **Rationale**: The spec wants both toggles to start collapsed every time the page opens (FR-001, FR-006), so the state must not outlive the component. `AGENTS.md` keeps *shared* state and form submission state in stores. An open/closed flag used by one component is neither.
- **Alternatives considered**: A flag per activity in `usePlanActivitiesStore`. Rejected: it would survive leaving the page, which the spec does not want, and it would add an unused field to the plan's data.

## 4. Advanced settings opening on an error (spec FR-004)

- **Decision**: A new component `components/advancedSettings.tsx` wraps `WeatherLimitFields`. It shows the fields when `open || hasLimitError`, where `hasLimitError` is true when any of the four limit fields has an error. A section with an error therefore stays open until the next Continue clears the error. The toggle shows the expanded state while forced open, and selecting it then does nothing visible. `PlanActivitySettings` places it between "Requires daylight" and "Remove" for Outdoor activities only (spec FR-005).
- **Rationale**: The fields are drawn from the same state that draws the error messages, so they arrive on the page in the same render. Then the existing first-error focus in `PlanActivitiesForm.finish` and the error summary links (`#<field id>`) find the field as before, without new timing code. A Zustand change outside a React event is rendered in a microtask queued before the `await` in `finish` continues. The existing test "moves focus to the first field with an error" proves it once it is changed to use a limit field.
- **Alternatives considered**:
  - Keeping the fields in the page with `hidden` and removing it on error. Rejected: the timing is the same, and a hidden field still holds its value only because the store holds it anyway.
  - Opening the section from `finish` before focusing. Rejected: it would need a ref or callback per activity, for the same result.
  - Fallback if the focus test fails: wrap the focus call in `requestAnimationFrame`. It is recorded here so the implementation does not invent another way.

## 5. Places toggle (spec FR-006 to FR-008)

- **Decision**: `ActivityPlaces` keeps its loading, unavailable and no-place branches unchanged. When there are one or more places, it renders a new component `components/nearbyPlacesList.tsx`. That component holds the open state and renders:
  - `<h3>` containing the `DisclosureButton` "Places (N)", named "Places (N), <activity name>";
  - the hint `<p>` "Places near your location where you can do this activity, nearest first.";
  - the existing `<ul className="places-list">` of `PlaceListItem`, only while open, inside a `<div id>` that the button controls.
- **Rationale**: Putting the button inside the heading keeps the step's heading outline (h2 activity, h3 Places) for screen reader users, as in the WAI disclosure pattern. A separate component that is only mounted when places exist means a toggle that appears after a Retry starts collapsed (spec Edge Cases). Activities in the list are keyed by id, so removing one keeps the others' state.
- **Alternatives considered**: Collapsing the whole activity section. Rejected: the summary line and forecast result must stay visible (FR-007).

## 6. Gap between step buttons (spec FR-009)

- **Decision**: The `<p>` that holds "Generate schedule" and "Back" on Places and forecast gets the class `step-actions`: `display: flex; flex-direction: column; gap: 8px` on phones, and `flex-direction: row; flex-wrap: wrap` from 40em. On phones this makes both full width and stacked, as `docs/ux-design.md` section 8 requires. Today they are inline at every width, because only `form button` is full width on phones and this row is not in a form. Schedule overview's single Back uses the same class, so a later second button gets the gap too.
- **Rationale**: This is the only place in the plan steps where a button and a button-styled link sit side by side; a search of `button-link` found no other pair. The 8 px matches `.plan-actions` (feature 011).
- **Alternatives considered**: A margin on `.button-link`. Rejected: it would also move the single "Create plan" links on Home and My plans.

## 7. "Back to My plans" after saving (spec FR-010)

- **Decision**: `ScheduleOverviewPage` reads `useSavePlanStore((state) => state.status === "saved")`. When true, the bottom link reads "Back to My plans" and goes to `/plans`; otherwise it stays "Back" to `/plan/places`.
- **Rationale**: `status === "saved"` is set only by a successful save, of a new plan or of changes (feature 011), and the store is reset when the page opens and closes. So it means exactly "saved in this visit", and a failed save leaves it on another status.
- **Alternatives considered**: Sending the user to My plans automatically after a save. Rejected: the review asked for the button to change, and the success message must stay readable.

## 8. My plans without words broken in the middle (spec FR-011 to FR-013)

- **Finding**: `main` and the navigation are `max-width: 40rem` (≈ 608 px of content) on every screen. The saved plans table turns from cards into a table from 40em. Five columns plus three buttons do not fit in 608 px. The cells use `overflow-wrap: anywhere`, so the browser makes room by breaking "EditMuseum" and "Panevėžys". The review's screenshot shows exactly this.
- **Decision**:
  1. **Wider My plans.** `MyPlansPage` wraps its content in `<div className="wide-page">`. From 64em (1024 px, the desktop breakpoint of `docs/ux-design.md` section 8), `body:has(.wide-page)` widens `main`, the navigation list and the success banner to `60rem`, so the header still lines up with the content.
  2. **Cards until the table fits.** Inside `.wide-page`, the saved plans list stays as cards below 64em. It is a table only from 64em.
  3. **Whole words in the table.** From 64em, the My plans table uses `table-layout: fixed` with column widths set in CSS: Location 9rem, Dates 7rem, Saved 12rem, actions 19rem, and the plan name takes the rest (about 11rem of the 58rem content width). Its cells use `overflow-wrap: break-word`. The actions need about 290 px: Open, Duplicate and Delete with 16 px padding, two 8 px gaps and the cell padding. With a fixed layout, a word breaks only when it alone is longer than its column (spec FR-012), and the table can never be wider than the page (FR-013).
  4. **Actions on one row.** Open and the PlanActions buttons sit in a `<div className="row-actions">`: flex, `gap: 8px`, and wrapping in the cards as today. In the table they fit on one line in the 19rem column. They are still allowed to wrap there, so enlarged text spacing or a smaller default font size wraps them inside the cell instead of pushing them past the page's edge (changed after the code review, T033).
  5. **Open as a button.** `Open` stays a `Link` (it navigates), with the class `row-action` styled like the row buttons: 1 px blue border, white fill, blue text, padding 8px 16px, minimum 44 × 44 px. The accessible name "Open <plan name>" is kept.
  6. **Home.** The Home block uses the same `SavedPlanList`, so it gets the Open button style. It keeps its existing layout: a table from 40em with `overflow-wrap: anywhere`. Fixed columns do not fit there: its page has only about 38rem of content, and the Location, Dates and Saved columns alone would take most of it, leaving the plan name about 1rem (found by the consistency analysis).
- **Rationale**: This keeps the UX rule "tables on desktop, cards on narrow screens, no horizontal scrolling". It is the only option that gives the review's "fit" without shrinking text. `:has()` is supported by every current browser (Chrome and Edge 105, Safari 15.4, Firefox 121), so `Layout` does not need to know which page is open.
- **Alternatives considered**:
  - Widening every page. Rejected: the forms and step pages are designed for 40rem, and that would be a redesign outside the review.
  - Always showing My plans as cards. Rejected: `docs/ux-design.md` section 8 wants a table on desktop.
  - Keeping `anywhere` and only adding width. Rejected: with an automatic layout a long name in one row still squeezes the short columns of every row.
  - Horizontal scrolling. Rejected: `docs/ux-design.md` section 8 has no horizontal-scroll views.
  - A route flag read by `Layout`. Kept as the fallback if jsdom's selector engine cannot handle `:has()` in `getComputedStyle`. The feature's CSS tests read the stylesheet text, so they do not depend on it.
- **Accounts table**: The administrator's User accounts table also uses the class `saved-plans`. Every new rule targets `.saved-plan-list` (a class added by `SavedPlanList`) or `.wide-page`, so that table is unchanged.

## 9. Tests that change

- **Decision**: Existing tests are updated only where the spec changes the behaviour they check, and each update keeps or strengthens the assertion:
  - Tests that type a weather limit first open "Advanced settings, <activity>": `ActivitySelectionPage.test.tsx` (18 lines), `keyboard.test.tsx` (9) and `accessibility.test.tsx` (8).
  - Tests that read places first open "Places (N), <activity>": `PlacesAndForecastPage.test.tsx`, `keyboard.test.tsx` and `accessibility.test.tsx`.
  - `responsive.test.tsx`: the rule `.plan-overview td, .saved-plans td { overflow-wrap: anywhere }` stays for the cards. A new test checks the desktop `.saved-plan-list` rules (fixed layout, `break-word`, nowrap actions) and the 64em `.wide-page` rules.
  - Tests that find Open by role `link` keep working, because Open is still a link.
- **Rationale**: Constitution III: tests are never weakened. An assertion that a field is visible becomes "visible after opening", plus a new assertion that it is hidden before.

## 10. Documentation

- **Decision**: Update `docs/ux-design.md` (spec FR-015):
  - Screen 5 and Form 4: Advanced settings.
  - Screen 6: the places toggle and hint.
  - Schedule overview: "Back to My plans".
  - The section 8 rows for My plans: desktop table from 1024 px with a wider page, cards below.

  The README does not change, because setup and commands are the same.
