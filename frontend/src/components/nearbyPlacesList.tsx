import { useState } from "react"
import type { NearbyPlace } from "../types/planPlaces"
import { DisclosureButton } from "./disclosureButton"
import { PlaceListItem } from "./placeListItem"

interface NearbyPlacesListProps {
  // The places of the activity's category, nearest first; at least one.
  places: NearbyPlace[]
  // The shown name, for example "Cycling 2", which names the toggle for screen readers.
  activityName: string
  // The id of the element that holds the list, controlled by the toggle.
  listId: string
}

// An activity's places on step 3 behind "Places (N)", closed at first, with a sentence saying what they are
// (feature 018 FR-006, FR-007). It is mounted only when places exist, so it starts closed each time the page
// opens and also when places arrive after a Retry (research section 5). The button sits in the heading, so
// the step keeps its heading outline.
export function NearbyPlacesList({
  places,
  activityName,
  listId,
}: NearbyPlacesListProps) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <h3>
        <DisclosureButton
          className="places-toggle"
          text={`Places (${places.length})`}
          name={activityName}
          expanded={open}
          controls={listId}
          onToggle={() => setOpen(!open)}
        />
      </h3>
      <p className="places-hint">
        Places near your location where you can do this activity, nearest first.
      </p>
      <div id={listId}>
        {open && (
          <ul className="places-list">
            {/* The server sends no id, and two places can share a name and rounded position; the list is
                never reordered on the page, so the position keys it. */}
            {places.map((place, index) => (
              <PlaceListItem key={index} place={place} />
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
