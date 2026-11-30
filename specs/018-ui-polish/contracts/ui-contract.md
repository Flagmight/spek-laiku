# UI Contract: UI Polish (018)

The feature has no API contract: no endpoint, request or response changes. This file fixes the user-facing interface that tests and the quickstart check: control names, roles, states and texts. `<name>` is the activity's shown name, for example "Cycling 2". `<plan>` is a saved plan's name.

## Activity selection (step 2): Advanced settings

| Item | Role and name | States and text |
| --- | --- | --- |
| Toggle | `button` "Advanced settings, <name>"; visible text "Advanced settings" with `▸`/`▾` (hidden from assistive technology) | `aria-expanded` `false` at first and `true` when open or forced open by a limit error; `aria-controls` = the fields' container id. Looks like a blue underlined link. Only on Outdoor activities. |
| Position | After "Requires daylight", before "Remove" | — |
| Fields (when shown) | `textbox` "Max wind (m/s)", "Max rain (mm/h)", "Min temperature (°C)", "Max temperature (°C)" | Same ids, hints, values and error messages as feature 005 |

## Places and forecast (step 3): places toggle

| Item | Role and name | States and text |
| --- | --- | --- |
| Heading | `heading` level 3 containing the toggle | — |
| Toggle | `button` "Places (N), <name>"; visible text "Places (N)" with `▸`/`▾` | `aria-expanded` `false` at first; `aria-controls` = the list container id |
| Hint | Text below the heading | "Places near your location where you can do this activity, nearest first." |
| List (when open) | `list` of places as feature 007: name, "N km away · area", `link` "View on map, <place> (opens in a new tab)" | — |
| No place / loading / unavailable | `heading` level 3 "Places" and the feature 007 content | No toggle |
| Step buttons | `button` "Generate schedule", `link` "Back" in one `.step-actions` row | 8 px gap; stacked full width on phones |

## Schedule overview (step 4)

| Condition | Bottom control |
| --- | --- |
| No successful save in this visit (including a failed save) | `link` "Back" to `/plan/places` |
| After "✓ Success: Plan saved." or "✓ Success: Changes saved." | `link` "Back to My plans" to `/plans` |

## My plans and the Home saved plans block

| Item | Role and name | Look |
| --- | --- | --- |
| Open | `link` "Open <plan>" to `/plans/<id>`, class `row-action` | Bordered button like Duplicate and Delete: white fill, blue border and text, minimum 44 × 44 px |
| Row actions | Open, then `button` "Duplicate <plan>" and `button` "Delete <plan>" (My plans only), inside `.row-actions` | One line with 8 px gaps in the table; wrapped below the card on narrow screens |
| Table | `table` "Your saved plans" (My plans) / Home caption unchanged, class `saved-plan-list` | My plans: table from 1024 px in a 60rem page, with words wrapping only at spaces unless a single word is longer than its column; cards below 1024 px. Home: layout unchanged (table from 40em, cards below). |
