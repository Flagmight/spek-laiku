import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"
import type { PlanAlternative, PlanCheck } from "../types/planCheck"
import type { RecordedRequest } from "./renderApp"
import {
  jsonResponse,
  renderAppWithLocation,
  routeFetch,
  signedInUser,
} from "./renderApp"
import { planCheckWith, problem, weekendPlan } from "./savedPlansFixtures"

const plan = weekendPlan
const checkRoute = `GET /api/plans/${plan.id}/check`

const wind = problem("wind", { time: "11:00", value: 9, limit: 8 })

const morning: PlanAlternative = {
  date: "2026-11-21",
  startTime: "07:00",
  endTime: "09:30",
  weather: { temperatureC: 5, rainMmPerHour: 0, windMs: 4.1, isIndoor: false },
}

const sunday: PlanAlternative = {
  date: "2026-11-22",
  startTime: "10:00",
  endTime: "12:30",
  weather: { temperatureC: 7, rainMmPerHour: 0.2, windMs: 3, isIndoor: false },
}

// The check of weekendPlan where Cycling (the first entry) is too windy, with the given alternatives.
function windyCycling(alternatives: PlanAlternative[]): PlanCheck {
  return planCheckWith([{ problems: [wind], alternatives }], plan)
}

function render(
  checkAnswer: (request: RecordedRequest) => Response | Promise<Response>,
) {
  const routes = routeFetch({
    "GET /api/auth/me": () => jsonResponse(200, signedInUser()),
    [`GET /api/plans/${plan.id}`]: () => jsonResponse(200, plan),
    [checkRoute]: checkAnswer,
  })
  renderAppWithLocation(`/plans/${plan.id}`)
  return routes
}

function entry(index: number) {
  return document.getElementById(`scheduled-entry-${index}`)!
}

// Feature 013 spec User Story 1, FR-002, FR-006, FR-007.
describe("PlanDetailsPage alternatives", () => {
  it("lists the alternatives below the entry's problems, each with its date, time and weather", async () => {
    render(() => jsonResponse(200, windyCycling([morning, sunday])))

    const group = await screen.findByRole("group", {
      name: "Alternatives for Cycling",
    })
    expect(entry(0)).toContainElement(group)
    expect(within(entry(0)).getByText("✗ Problem")).toBeInTheDocument()

    const rows = within(group).getAllByRole("row").slice(1)
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByRole("rowheader")).toHaveTextContent(
      "Sat 21 Nov, 07:00–09:30",
    )
    expect(rows[0]).toHaveTextContent(
      "Weather: 4.1 m/s wind, 0 mm/h rain, 5 °C",
    )
    expect(within(rows[1]!).getByRole("rowheader")).toHaveTextContent(
      "Sun 22 Nov, 10:00–12:30",
    )
  })

  it("says so when no alternative fits", async () => {
    render(() => jsonResponse(200, windyCycling([])))

    const group = await screen.findByRole("group", {
      name: "Alternatives for Cycling",
    })
    expect(group).toHaveTextContent(
      "No alternative found for this activity. Keep it or remove it.",
    )
    expect(within(group).queryByRole("table")).toBeNull()
  })

  it("shows nothing for an entry without problems or one that has started", async () => {
    render(() =>
      jsonResponse(
        200,
        planCheckWith(
          [{ past: true, weather: null, problems: [], alternatives: [] }],
          plan,
        ),
      ),
    )

    await screen.findByText(
      "✓ No problems found. Your plan fits the current forecast.",
    )
    expect(
      screen.queryByRole("group", { name: /^Alternatives for/ }),
    ).toBeNull()
  })

  it("shows nothing when the check fails", async () => {
    render(() => jsonResponse(503, { status: 503, service: "forecast" }))

    await screen.findByText(
      "Error: The forecast could not be updated. Your saved plan is unchanged.",
    )
    expect(
      screen.queryByRole("group", { name: /^Alternatives for/ }),
    ).toBeNull()
  })
})

// Cycling moved to 07:00 and saved now (feature 013 spec FR-008).
const movedPlan = {
  ...plan,
  savedAt: "2026-11-20T09:00:00Z",
  scheduled: [
    { ...plan.scheduled[0]!, startTime: "07:00", endTime: "09:30" },
    plan.scheduled[1]!,
  ],
}

const moveRoute = `POST /api/plans/${plan.id}/schedule/0/move`

// The plan page where the first load and check show Cycling too windy, and every later load and check show the
// moved plan, which fits.
function renderAccept(
  move: (request: RecordedRequest) => Response | Promise<Response>,
  { changedElsewhere = false } = {},
) {
  // The plan as the server holds it: the moved plan once a move succeeded, or once a move found that another tab
  // changed it.
  let saved = plan
  return routeFetch({
    "GET /api/auth/me": () => jsonResponse(200, signedInUser()),
    [`GET /api/plans/${plan.id}`]: () => jsonResponse(200, saved),
    [checkRoute]: () =>
      jsonResponse(
        200,
        saved === plan
          ? windyCycling([morning, sunday])
          : planCheckWith([], movedPlan),
      ),
    [moveRoute]: async (request) => {
      const response = await move(request)
      if (response.status === 200 || changedElsewhere) {
        saved = movedPlan
      }
      return response
    },
  })
}

// Feature 013 spec User Story 2, FR-008 to FR-010, FR-014 to FR-016, FR-019.
describe("PlanDetailsPage accept", () => {
  async function accept() {
    const user = userEvent.setup()
    renderAppWithLocation(`/plans/${plan.id}`)
    const button = await screen.findByRole("button", {
      name: "Accept Cycling, Sat 21 Nov 07:00–09:30",
    })
    await user.click(button)
    return { user, button }
  }

  it("applies the change, announces it, shows the moved entry and moves focus to it", async () => {
    let release: (response: Response) => void = () => {}
    const { requests } = renderAccept(
      () => new Promise<Response>((resolve) => (release = resolve)),
    )

    const { button } = await accept()
    const region = screen.getByRole("region", { name: "Plan check" })
    expect(within(region).getByRole("status")).toHaveTextContent(
      "Applying changes…",
    )
    expect(button).toHaveAttribute("aria-disabled", "true")
    release(jsonResponse(200, movedPlan))

    await waitFor(() =>
      expect(within(region).getByRole("status")).toHaveTextContent(
        "✓ Success: Changes applied.",
      ),
    )
    await waitFor(() => expect(entry(0)).toHaveFocus())
    expect(entry(0)).toHaveTextContent("07:00–09:30")
    expect(
      requests.filter((request) => request.path.endsWith("/move")),
    ).toHaveLength(1)
  })

  it("says the alternative no longer fits and checks the plan again", async () => {
    const { requests } = renderAccept(() =>
      jsonResponse(409, { status: 409, code: "noLongerFits" }),
    )

    await accept()

    expect(
      await screen.findByText(
        "This alternative no longer fits the forecast. Choose another.",
      ),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(
        requests.filter((request) => request.path.endsWith("/check")),
      ).toHaveLength(2),
    )
  })

  it("says the plan changed, shows it as saved now and checks it again", async () => {
    const { requests } = renderAccept(
      () => jsonResponse(409, { status: 409, code: "planChanged" }),
      { changedElsewhere: true },
    )

    await accept()

    expect(
      await screen.findByText(
        "This plan was changed since it was checked. It is checked again now.",
      ),
    ).toBeInTheDocument()
    await waitFor(() => expect(entry(0)).toHaveTextContent("07:00–09:30"))
    expect(
      requests.filter((request) => request.path === `/api/plans/${plan.id}`),
    ).toHaveLength(2)
  })

  it("shows the weather error with Retry, which sends the change again", async () => {
    let moves = 0
    const { requests } = renderAccept(() =>
      ++moves === 1
        ? jsonResponse(503, { status: 503, service: "forecast" })
        : jsonResponse(200, movedPlan),
    )
    const { user } = await accept()

    const region = screen.getByRole("region", { name: "Plan check" })
    const alert = await within(region).findByText(
      "Error: The forecast could not be updated. Your saved plan is unchanged.",
    )
    expect(entry(0)).toHaveTextContent("10:00–13:00")
    await user.click(
      within(alert.parentElement!).getByRole("button", { name: "Retry" }),
    )

    await waitFor(() =>
      expect(within(region).getByRole("status")).toHaveTextContent(
        "✓ Success: Changes applied.",
      ),
    )
    expect(
      requests.filter((request) => request.path.endsWith("/move")),
    ).toHaveLength(2)
  })

  it("shows the server error with Retry", async () => {
    renderAccept(() => jsonResponse(500, {}))

    await accept()

    expect(
      await screen.findByText(
        "Error: Changes could not be applied. Try again.",
      ),
    ).toBeInTheDocument()
  })
})

// Cycling removed from the schedule and saved now (feature 013 spec FR-013).
const removedPlan = {
  ...plan,
  savedAt: "2026-11-20T09:00:00Z",
  scheduled: [{ ...plan.scheduled[1]!, travel: null }],
  unscheduled: [
    ...plan.unscheduled,
    { activityName: "Cycling", reason: "removed" as const },
  ],
}

const removeRoute = `POST /api/plans/${plan.id}/schedule/0/remove`

// The plan page with Cycling too windy and the given alternatives; a remove saves removedPlan.
function renderChoices(alternatives: PlanAlternative[]) {
  let saved = plan
  return routeFetch({
    "GET /api/auth/me": () => jsonResponse(200, signedInUser()),
    [`GET /api/plans/${plan.id}`]: () => jsonResponse(200, saved),
    [checkRoute]: () =>
      jsonResponse(
        200,
        saved === plan
          ? windyCycling(alternatives)
          : planCheckWith([], removedPlan),
      ),
    [removeRoute]: () => {
      saved = removedPlan
      return jsonResponse(200, removedPlan)
    },
  })
}

// Feature 013 spec User Story 3, FR-011 to FR-013, FR-019.
describe("PlanDetailsPage reject, keep and remove", () => {
  it("hides a rejected alternative without asking the server, and moves focus to the next one", async () => {
    const { requests } = renderChoices([morning, sunday])
    const user = userEvent.setup()
    renderAppWithLocation(`/plans/${plan.id}`)

    await user.click(
      await screen.findByRole("button", {
        name: "Reject Cycling, Sat 21 Nov 07:00–09:30",
      }),
    )

    const group = screen.getByRole("group", {
      name: "Alternatives for Cycling",
    })
    expect(within(group).getAllByRole("row").slice(1)).toHaveLength(1)
    expect(
      screen.getByRole("button", {
        name: "Accept Cycling, Sun 22 Nov 10:00–12:30",
      }),
    ).toHaveFocus()
    expect(
      requests.filter((request) => request.method === "POST"),
    ).toHaveLength(0)
  })

  it("offers Keep and Remove from schedule once every alternative is rejected, and shows them again after Recalculate", async () => {
    renderChoices([morning])
    const user = userEvent.setup()
    renderAppWithLocation(`/plans/${plan.id}`)

    await user.click(
      await screen.findByRole("button", {
        name: "Reject Cycling, Sat 21 Nov 07:00–09:30",
      }),
    )

    const group = screen.getByRole("group", {
      name: "Alternatives for Cycling",
    })
    expect(group).toHaveTextContent(
      "No other alternative. Keep it or remove it.",
    )
    expect(group).toHaveFocus()
    expect(
      within(group).getByRole("button", { name: "Keep Cycling" }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Recalculate" }))

    expect(
      await screen.findByRole("button", {
        name: "Accept Cycling, Sat 21 Nov 07:00–09:30",
      }),
    ).toBeInTheDocument()
  })

  it("keeps the activity without asking the server and moves focus to its entry", async () => {
    const { requests } = renderChoices([])
    const user = userEvent.setup()
    renderAppWithLocation(`/plans/${plan.id}`)

    await user.click(
      await screen.findByRole("button", { name: "Keep Cycling" }),
    )

    expect(entry(0)).toHaveFocus()
    expect(entry(0)).toHaveTextContent("✗ Problem")
    expect(
      requests.filter((request) => request.method === "POST"),
    ).toHaveLength(0)
  })

  it("removes the activity, lists it as removed and moves focus to the unscheduled heading", async () => {
    const { requests } = renderChoices([])
    const user = userEvent.setup()
    renderAppWithLocation(`/plans/${plan.id}`)

    await user.click(
      await screen.findByRole("button", {
        name: "Remove Cycling from schedule",
      }),
    )

    const heading = await screen.findByRole("heading", {
      name: "Could not be scheduled",
    })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(
      screen.getByText("Cycling: Removed from the schedule"),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole("region", { name: "Plan check" })).getByRole(
        "status",
      ),
    ).toHaveTextContent("✓ Success: Changes applied.")
    expect(
      requests.filter((request) => request.path.endsWith("/remove")),
    ).toHaveLength(1)
  })
})

// Feature 013 spec FR-014, Edge Cases: removing the last scheduled activity.
describe("PlanDetailsPage empty plan", () => {
  it("says nothing is scheduled and offers no Recalculate", async () => {
    const single = { ...plan, scheduled: [plan.scheduled[0]!] }
    const empty = {
      ...single,
      savedAt: "2026-11-20T09:00:00Z",
      scheduled: [],
      unscheduled: [{ activityName: "Cycling", reason: "removed" as const }],
    }
    let saved = single
    routeFetch({
      "GET /api/auth/me": () => jsonResponse(200, signedInUser()),
      [`GET /api/plans/${plan.id}`]: () => jsonResponse(200, saved),
      [checkRoute]: () =>
        jsonResponse(
          200,
          saved === single
            ? planCheckWith([{ problems: [wind], alternatives: [] }], single)
            : {
                ...planCheckWith([], empty),
                status: "empty",
                forecastUpdatedAt: null,
              },
        ),
      [removeRoute]: () => {
        saved = empty
        return jsonResponse(200, empty)
      },
    })
    const user = userEvent.setup()
    renderAppWithLocation(`/plans/${plan.id}`)

    await user.click(
      await screen.findByRole("button", {
        name: "Remove Cycling from schedule",
      }),
    )

    expect(
      await screen.findByText(
        /No activities are scheduled\. Nothing to check\./,
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Recalculate" })).toBeNull()
    expect(
      screen.queryByText(/No suitable time found for any activity/),
    ).toBeNull()
  })
})
