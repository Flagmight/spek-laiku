import { fireEvent, screen } from "@testing-library/react"
import type { UserEvent } from "@testing-library/user-event"

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

// Opens a toggle that starts closed, with the test's userEvent when it has one. A toggle that is already open
// stays open, so a test can call this again after a re-render.
async function open(toggle: HTMLElement, user?: UserEvent) {
  if (toggle.getAttribute("aria-expanded") === "false") {
    if (user) {
      await user.click(toggle)
    } else {
      fireEvent.click(toggle)
    }
  }
  return toggle
}

// Opens one activity's "Advanced settings" on Activity selection, where the weather limits are (feature 018 FR-001).
export async function openAdvancedSettings(
  activityName: string,
  user?: UserEvent,
) {
  const toggle = await screen.findByRole("button", {
    name: `Advanced settings, ${activityName}`,
  })
  return open(toggle, user)
}

// Opens one activity's "Places (N)" on Places and forecast, where its places are listed (feature 018 FR-006).
export async function openPlaces(activityName: string, user?: UserEvent) {
  const toggle = await screen.findByRole("button", {
    name: new RegExp(`^Places \\(\\d+\\), ${escapeRegExp(activityName)}$`),
  })
  return open(toggle, user)
}
