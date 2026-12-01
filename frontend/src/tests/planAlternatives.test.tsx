import { screen, within } from "@testing-library/react"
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
