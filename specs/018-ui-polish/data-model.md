# Data Model: UI Polish (018)

**Date**: 2026-11-30 | **Spec**: [spec.md](spec.md)

## Persistent data

**No change.** This feature adds, removes or changes no entity, table, column, migration, request or response. Plan activities, their weather limits and saved plans are stored and sent exactly as in features 005, 010 and 011.

## Page state the feature adds

All of it is local component state, created collapsed when the component mounts and dropped when it unmounts (research section 3). None of it is saved or sent.

| State | Owner | Values | Starts | Changes |
| --- | --- | --- | --- | --- |
| Advanced settings open | `AdvancedSettings`, one per outdoor activity on step 2 | `open: boolean` | `false` when step 2 opens or the activity is added | Toggle selected. **Shown** = `open` or a limit field has an error (spec FR-004). |
| Places open | `NearbyPlacesList`, one per activity with ≥ 1 place on step 3 | `open: boolean` | `false` when step 3 opens, or when places first arrive (also after a Retry) | Toggle selected. Kept while other activities are removed (keyed by activity id). |

## Derived values the feature reads

| Value | Source | Used for |
| --- | --- | --- |
| Limit error on an activity | `errors.maxWindMs`, `maxRainMmPerHour`, `minTemperatureC`, `maxTemperatureC` from `usePlanActivitiesCheckStore` (status `invalid`) | Forcing Advanced settings open |
| Saved in this visit | `useSavePlanStore.status === "saved"` | "Back to My plans" instead of "Back" (spec FR-010) |
| Number of places | `places.length` from `usePlanPlacesStore` | The "Places (N)" text |
