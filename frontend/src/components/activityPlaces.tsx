import type { StepPartState } from "../helpers/stepPartState"
import type { NearbyPlace } from "../types/planPlaces"
import { NearbyPlacesList } from "./nearbyPlacesList"

interface ActivityPlacesProps {
  // Whether the places arrived, are being asked for again, or could not be loaded.
  state: StepPartState
  // The places of the activity's category, nearest first, when they arrived.
  places: NearbyPlace[] | undefined
  // The search radius, for the no-place flag.
  radiusKm: number
  // The activity's id, for the id of its places list.
  activityId: string
  // The shown name, for example "Cycling 2", which names the flag's buttons for screen readers.
  activityName: string
  onRemove: () => void
  onChange: () => void
}

// The "Places" part of an activity on step 3 (spec FR-017 to FR-019). The server already chose and ordered
// the places; this only lists them, behind a "Places (N)" toggle (feature 018 FR-006). Without any place the
// activity is flagged with the reason and the two things the user can do, and it is never removed without the
// user's action (project FR-036). Without places (a failure or a Retry) nothing is flagged: there is no answer
// to flag it with (spec FR-009). Neither of those has a toggle (feature 018 FR-008).
export function ActivityPlaces({
  state,
  places,
  radiusKm,
  activityId,
  activityName,
  onRemove,
  onChange,
}: ActivityPlacesProps) {
  if (state !== "loaded" || !places) {
    return (
      <>
        <h3>Places</h3>
        <p>
          {state === "retrying" ? "Getting nearby places…" : "Not available"}
        </p>
      </>
    )
  }

  if (places.length > 0) {
    return (
      <NearbyPlacesList
        places={places}
        activityName={activityName}
        listId={`places-${activityId}`}
      />
    )
  }

  return (
    <>
      <h3>Places</h3>
      <div className="no-place">
        <p>✗ No place found within {radiusKm} km.</p>
        <button
          type="button"
          aria-label={`Remove, ${activityName}`}
          onClick={onRemove}
        >
          Remove
        </button>
        <button
          type="button"
          aria-label={`Change activity, ${activityName}`}
          onClick={onChange}
        >
          Change activity
        </button>
      </div>
    </>
  )
}
