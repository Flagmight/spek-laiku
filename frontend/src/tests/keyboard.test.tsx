import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { usePlanActivitiesStore } from "../stores/usePlanActivitiesStore"
import { usePlanEditStore } from "../stores/usePlanEditStore"
import { usePlanSetupStore } from "../stores/usePlanSetupStore"
import type { PlanCategory } from "../types/planActivity"
import {
  jsonResponse,
  renderApp,
  routeFetch,
  signedInUser as routeSignedInUser,
} from "./renderApp"
import {
  accountList,
  activeUser,
  suspendedUser,
  withStatus,
} from "./adminAccountsFixtures"
import {
  oneUnavailable,
  serviceStatusRoutes,
  statusRoute,
} from "./serviceStatusFixtures"
import {
  alternativesPlan,
  alternativesRoutes,
  morning,
  sunday,
} from "./planAlternativesFixtures"
import { openCategories } from "./planCategories"
import { openAdvancedSettings, openPlaces } from "./planToggles"
import {
  acceptMuseumPlan,
  longPlanName,
  savedPlanId,
  savedPlanRoutes,
  savedPlanSummaries,
  twoProblemRoutes,
} from "./savedPlansFixtures"
import { forecastRoutes } from "./forecastFixtures"
import { placesRoutes } from "./placesFixtures"
import { acceptKayakingAndMuseum, placesStepRoutes } from "./placesStep"

// The visitor is signed out; every registration request gets the given answer.
function stubApi(answer: () => Response) {
  const fetchMock = vi.fn((path: string) =>
    Promise.resolve(
      path === "/api/registration" ? answer() : jsonResponse(401),
    ),
  )
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

function registrationCalls(fetchMock: ReturnType<typeof stubApi>) {
  return fetchMock.mock.calls.filter(([path]) => path === "/api/registration")
}

describe("keyboard use of the Register page", () => {
  it("reaches the skip link, the navigation, the three fields and submit in that order", async () => {
    stubApi(() => jsonResponse(201, {}))
    const user = userEvent.setup()
    renderApp("/register")
    await screen.findByLabelText("Email")

    const expected = [
      screen.getByRole("link", { name: "Skip to main content" }),
      screen.getByRole("link", { name: "Home" }),
      screen.getByRole("link", { name: "Create plan" }),
      screen.getByRole("link", { name: "Log in" }),
      screen.getByRole("link", { name: "Register" }),
      screen.getByLabelText("Email"),
      screen.getByLabelText("Password"),
      screen.getByLabelText("Confirm password"),
      screen.getByRole("button", { name: "Create account" }),
    ]
    for (const element of expected) {
      await user.tab()
      expect(element).toHaveFocus()
    }
  })

  it.each(["Email", "Password", "Confirm password"])(
    "submits the form when Enter is pressed in %s",
    async (label) => {
      const fetchMock = stubApi(() => jsonResponse(500))
      const user = userEvent.setup()
      renderApp("/register")
      await user.type(await screen.findByLabelText("Email"), "user@example.com")
      await user.type(screen.getByLabelText("Password"), "Password123!")
      await user.type(screen.getByLabelText("Confirm password"), "Password123!")

      await user.click(screen.getByLabelText(label))
      await user.keyboard("{Enter}")

      await vi.waitFor(() =>
        expect(registrationCalls(fetchMock)).toHaveLength(1),
      )
    },
  )

  it("lets a visitor register using only the keyboard", async () => {
    stubApi(() => jsonResponse(201, {}))
    const user = userEvent.setup()
    renderApp("/register")
    await screen.findByLabelText("Email")

    await user.tab() // Skip to main content
    await user.keyboard("{Enter}")
    await user.tab()
    expect(screen.getByLabelText("Email")).toHaveFocus()
    await user.keyboard("user@example.com")
    await user.tab()
    await user.keyboard("Password123!")
    await user.tab()
    await user.keyboard("Password123!")
    await user.tab()
    expect(screen.getByRole("button", { name: "Create account" })).toHaveFocus()
    await user.keyboard("{Enter}")

    expect(
      await screen.findByText("✓ Success: Account created."),
    ).toBeInTheDocument()
  })

  it("reaches the error summary links and moves focus to a field with Enter", async () => {
    stubApi(() =>
      jsonResponse(400, {
        errors: {
          email: ["Enter your email address."],
          password: ["Enter a password."],
        },
      }),
    )
    const user = userEvent.setup()
    renderApp("/register")
    await user.click(
      await screen.findByRole("button", { name: "Create account" }),
    )
    const summary = await screen.findByRole("alert", { name: "Error summary" })
    const passwordLink = within(summary).getByRole("link", {
      name: "Error: Enter a password.",
    })

    // Focus is on Email (the first invalid field); the summary comes before it.
    await user.tab({ shift: true })
    expect(passwordLink).toHaveFocus()
    await user.keyboard("{Enter}")

    expect(screen.getByLabelText("Password")).toHaveFocus()
  })

  it("reaches Retry after the submit button and retries with Enter", async () => {
    const fetchMock = stubApi(() => jsonResponse(500))
    const user = userEvent.setup()
    renderApp("/register")
    await user.type(await screen.findByLabelText("Email"), "user@example.com")
    await user.type(screen.getByLabelText("Password"), "Password123!")
    await user.type(screen.getByLabelText("Confirm password"), "Password123!")
    await user.keyboard("{Enter}")
    await screen.findByRole("button", { name: "Retry" })

    screen.getByRole("button", { name: "Create account" }).focus()
    await user.tab()
    expect(screen.getByRole("button", { name: "Retry" })).toHaveFocus()
    await user.keyboard("{Enter}")

    await vi.waitFor(() => expect(registrationCalls(fetchMock)).toHaveLength(2))
  })
})

const signedInUser = {
  email: "user@example.com",
  role: "Registered User",
  accountStatus: "Active",
}

// The visitor is signed out; every login request gets the given answer.
function stubLoginApi(answer: () => Response) {
  const fetchMock = vi.fn((path: string) =>
    Promise.resolve(path === "/api/auth/login" ? answer() : jsonResponse(401)),
  )
  vi.stubGlobal("fetch", fetchMock)
  return fetchMock
}

describe("keyboard use of the Log in page", () => {
  it("reaches the skip link, the navigation, the fields, submit and the Register link in that order", async () => {
    stubLoginApi(() => jsonResponse(401))
    const user = userEvent.setup()
    renderApp("/login")
    await screen.findByLabelText("Email")

    const expected = [
      screen.getByRole("link", { name: "Skip to main content" }),
      screen.getByRole("link", { name: "Home" }),
      screen.getByRole("link", { name: "Create plan" }),
      screen.getByRole("link", { name: "Log in" }),
      screen.getByRole("link", { name: "Register" }),
      screen.getByLabelText("Email"),
      screen.getByLabelText("Password"),
      screen.getByRole("button", { name: "Log in" }),
      screen.getByRole("link", { name: "Create an account" }),
    ]
    for (const element of expected) {
      await user.tab()
      expect(element).toHaveFocus()
    }
  })

  it.each(["Email", "Password"])(
    "submits the form when Enter is pressed in %s",
    async (label) => {
      const fetchMock = stubLoginApi(() => jsonResponse(500))
      const user = userEvent.setup()
      renderApp("/login")
      await user.type(await screen.findByLabelText("Email"), "user@example.com")
      await user.type(screen.getByLabelText("Password"), "Password123!")

      await user.click(screen.getByLabelText(label))
      await user.keyboard("{Enter}")

      await vi.waitFor(() =>
        expect(
          fetchMock.mock.calls.filter(([path]) => path === "/api/auth/login"),
        ).toHaveLength(1),
      )
    },
  )
})

describe("keyboard use of Log out", () => {
  it("reaches Log out after Home, Create plan, My plans and Account and logs out with Enter", async () => {
    let signedIn = true
    vi.stubGlobal(
      "fetch",
      vi.fn((path: string) => {
        // Home asks for an Active Registered User's saved plans (feature 010); none here.
        if (path === "/api/plans") {
          return Promise.resolve(jsonResponse(200, []))
        }

        if (path === "/api/auth/logout") {
          signedIn = false
          return Promise.resolve(new Response(null, { status: 204 }))
        }

        return Promise.resolve(
          signedIn ? jsonResponse(200, signedInUser) : jsonResponse(401),
        )
      }),
    )
    const user = userEvent.setup()
    renderApp("/")
    const logOut = await screen.findByRole("button", { name: "Log out" })

    await user.tab() // Skip to main content
    await user.tab()
    expect(screen.getByRole("link", { name: "Home" })).toHaveFocus()
    await user.tab()
    expect(
      within(screen.getByRole("navigation", { name: "Main" })).getByRole(
        "link",
        { name: "Create plan" },
      ),
    ).toHaveFocus()
    await user.tab()
    expect(screen.getByRole("link", { name: "My plans" })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole("link", { name: "Account" })).toHaveFocus()
    await user.tab()
    expect(logOut).toHaveFocus()
    await user.keyboard("{Enter}")

    expect(
      await screen.findByText("✓ Success: You have logged out."),
    ).toBeInTheDocument()
  })
})

describe("keyboard use of the Activity categories page", () => {
  const kayaking = {
    id: "id-kayaking",
    name: "Kayaking",
    type: "Outdoor",
    defaultDurationHours: 2,
    requiresDaylight: true,
    maxWindMs: 8,
    maxRainMmPerHour: 0.5,
    minTemperatureC: 15,
    maxTemperatureC: 35,
    placeTags: ["leisure=slipway", "sport=canoe"],
    version: 1,
  }
  const museum = {
    ...kayaking,
    id: "id-museum",
    name: "Museum",
    type: "Indoor",
    requiresDaylight: false,
    maxWindMs: null,
    maxRainMmPerHour: null,
    minTemperatureC: null,
    maxTemperatureC: null,
    placeTags: ["tourism=museum"],
  }

  function stubAdministrator() {
    return routeFetch({
      ...forecastRoutes,
      ...placesRoutes,
      "GET /api/auth/me": () =>
        jsonResponse(200, routeSignedInUser("Administrator")),
      "GET /api/admin/categories": () => jsonResponse(200, [kayaking, museum]),
      "POST /api/admin/categories": () => jsonResponse(201, museum),
    })
  }

  it("reaches the skip link, the navigation, Create category and each Edit button in that order", async () => {
    stubAdministrator()
    const user = userEvent.setup()
    renderApp("/admin/categories")
    await screen.findByRole("button", { name: "Edit Museum" })

    const expected = [
      screen.getByRole("link", { name: "Skip to main content" }),
      screen.getByRole("link", { name: "Home" }),
      screen.getByRole("link", { name: "Service status" }),
      screen.getByRole("link", { name: "Categories" }),
      screen.getByRole("link", { name: "Users" }),
      screen.getByRole("button", { name: "Log out" }),
      screen.getByRole("button", { name: "Create category" }),
      screen.getByRole("button", { name: "Edit Kayaking" }),
      screen.getByRole("button", { name: "Edit Museum" }),
    ]
    for (const element of expected) {
      await user.tab()
      expect(element).toHaveFocus()
    }
  })

  it("reaches the form fields in page order and changes the type with the arrow keys", async () => {
    stubAdministrator()
    const user = userEvent.setup()
    renderApp("/admin/categories")
    await user.click(
      await screen.findByRole("button", { name: "Edit Kayaking" }),
    )
    expect(screen.getByRole("heading", { name: "Edit Kayaking" })).toHaveFocus()

    const expected = [
      screen.getByLabelText("Name"),
      screen.getByRole("radio", { name: "Outdoor" }),
      screen.getByLabelText("Default duration (h)"),
      screen.getByLabelText("Max wind (m/s)"),
      screen.getByLabelText("Max rain (mm/h)"),
      screen.getByLabelText("Min temperature (°C)"),
      screen.getByLabelText("Max temperature (°C)"),
      screen.getByRole("checkbox", { name: "Requires daylight" }),
      screen.getByLabelText("Map place tags"),
      screen.getByRole("button", { name: "Save" }),
      screen.getByRole("button", { name: "Cancel" }),
    ]
    for (const element of expected) {
      await user.tab()
      expect(element).toHaveFocus()
    }

    screen.getByRole("radio", { name: "Outdoor" }).focus()
    await user.keyboard("{ArrowLeft}")

    expect(screen.getByRole("radio", { name: "Indoor" })).toBeChecked()
    expect(screen.queryByLabelText("Max wind (m/s)")).not.toBeInTheDocument()
  })

  it("creates a category using only the keyboard", async () => {
    const { requests } = stubAdministrator()
    const user = userEvent.setup()
    renderApp("/admin/categories")
    await screen.findByRole("button", { name: "Edit Museum" })
    // Skip link, Home, Service status, Categories, Users (feature 014), Log out, then Create category.
    for (let step = 0; step < 7; step++) {
      await user.tab()
    }
    expect(
      screen.getByRole("button", { name: "Create category" }),
    ).toHaveFocus()
    await user.keyboard("{Enter}")

    await user.tab()
    await user.keyboard("Gallery")
    await user.tab()
    expect(screen.getByRole("radio", { name: "Indoor" })).toHaveFocus()
    await user.keyboard(" ")
    await user.tab()
    await user.keyboard("1.5")
    await user.tab() // Requires daylight stays unchecked
    await user.tab()
    await user.keyboard("tourism=gallery{Enter}")

    expect(
      await screen.findByText("✓ Success: Category saved."),
    ).toBeInTheDocument()
    expect(
      requests.find((request) => request.method === "POST")?.body,
    ).toMatchObject({
      name: "Gallery",
      type: "Indoor",
      defaultDurationHours: 1.5,
      requiresDaylight: false,
      placeTags: "tourism=gallery",
    })
  })
})

const kaunas = {
  id: 598316,
  name: "Kaunas",
  area: "Kaunas County",
  latitude: 54.90156,
  longitude: 23.90909,
}

// A visitor on Plan setup; every search answers with Kaunas, whatever was typed so far.
function stubPlanSetup() {
  const found = () => jsonResponse(200, { locations: [kaunas] })
  return routeFetch({
    ...forecastRoutes,
    ...placesRoutes,
    "GET /api/auth/me": () => jsonResponse(401),
    "GET /api/plan-setup/period": () =>
      jsonResponse(200, {
        firstDate: "2026-11-04",
        lastDate: "2026-11-10",
        maxDates: 7,
      }),
    "GET /api/locations?query=Ka": found,
    "GET /api/locations?query=Kau": found,
    "GET /api/locations?query=Kaun": found,
    "GET /api/plan-activities/categories": () =>
      jsonResponse(200, { categories: [], maxActivities: 10 }),
    "POST /api/plan-setup/check": () =>
      jsonResponse(200, {
        location: kaunas,
        dates: ["2026-11-07"],
        maxTravelDistanceKm: 30,
      }),
  })
}

describe("keyboard use of the Plan setup page", () => {
  it("reaches the skip link, the navigation, Location, the dates, the distance and Continue in that order", async () => {
    usePlanSetupStore.getState().addDate("2026-11-07")
    stubPlanSetup()
    const user = userEvent.setup()
    renderApp("/plan/setup")
    await waitFor(() =>
      expect(
        screen.getByLabelText("Dates", { selector: "input" }),
      ).toBeEnabled(),
    )

    const expected = [
      screen.getByRole("link", { name: "Skip to main content" }),
      screen.getByRole("link", { name: "Home" }),
      screen.getByRole("link", { name: "Create plan" }),
      screen.getByRole("link", { name: "Log in" }),
      screen.getByRole("link", { name: "Register" }),
      // Step 1 of the progress bar is the current page, so it has nothing to focus.
      screen.getByRole("combobox", { name: "Location" }),
      screen.getByLabelText("Dates", { selector: "input" }),
      screen.getByRole("button", { name: "Add date" }),
      screen.getByRole("button", { name: "Remove Sat 7 Nov 2026" }),
      screen.getByLabelText("Maximum travel distance (km)"),
      screen.getByRole("button", { name: "Continue" }),
    ]
    for (const element of expected) {
      await user.tab()
      expect(element).toHaveFocus()
    }
  })

  it("chooses a place, adds a date and continues with the keyboard only", async () => {
    stubPlanSetup()
    const user = userEvent.setup()
    renderApp("/plan/setup")
    const location = await screen.findByRole("combobox", { name: "Location" })
    await waitFor(() =>
      expect(
        screen.getByLabelText("Dates", { selector: "input" }),
      ).toBeEnabled(),
    )

    location.focus()
    await user.keyboard("Kaun")
    await screen.findByRole("option", { name: "Kaunas, Kaunas County" })
    await user.keyboard("{ArrowDown}{Enter}")
    expect(location).toHaveValue("Kaunas, Kaunas County")

    await user.tab()
    expect(screen.getByLabelText("Dates", { selector: "input" })).toHaveFocus()
    // The browser's own date picker fills the value; it is keyboard operable.
    fireEvent.change(screen.getByLabelText("Dates", { selector: "input" }), {
      target: { value: "2026-11-07" },
    })
    await user.tab()
    await user.keyboard("{Enter}")
    expect(
      within(screen.getByRole("group", { name: "Dates" })).getByText(
        "Sat 7 Nov 2026",
      ),
    ).toBeInTheDocument()

    await user.tab() // Remove Sat 7 Nov 2026
    await user.tab() // Maximum travel distance
    await user.tab()
    expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus()
    await user.keyboard("{Enter}")

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Activity selection",
      }),
    ).toBeInTheDocument()
  })
})

const kayaking: PlanCategory = {
  id: "category-kayaking",
  name: "Kayaking",
  type: "Outdoor",
  defaultDurationHours: 2,
  requiresDaylight: true,
  maxWindMs: 8,
  maxRainMmPerHour: 0.5,
  minTemperatureC: 15,
  maxTemperatureC: 35,
}

const museum: PlanCategory = {
  id: "category-museum",
  name: "Museum",
  type: "Indoor",
  defaultDurationHours: 2,
  requiresDaylight: false,
  maxWindMs: null,
  maxRainMmPerHour: null,
  minTemperatureC: null,
  maxTemperatureC: null,
}

describe("keyboard use of the Activity selection page", () => {
  function renderActivitySelection() {
    usePlanSetupStore.getState().setChecked({
      location: kaunas,
      dates: ["2026-11-07"],
      maxTravelDistanceKm: 30,
    })
    const fetch = routeFetch({
      ...forecastRoutes,
      ...placesRoutes,
      "GET /api/auth/me": () => jsonResponse(401),
      "GET /api/plan-activities/categories": () =>
        jsonResponse(200, {
          categories: [kayaking, museum],
          maxActivities: 10,
        }),
      "POST /api/plan-activities/check": () =>
        jsonResponse(200, {
          activities: [
            {
              categoryId: kayaking.id,
              name: "Kayaking",
              type: "Outdoor",
              durationHours: 3,
              requiresDaylight: true,
              maxWindMs: 8,
              maxRainMmPerHour: 0.5,
              minTemperatureC: 15,
              maxTemperatureC: 35,
            },
          ],
        }),
    })
    renderApp("/plan/activities")
    return fetch
  }

  it("reaches the page in the documented order", async () => {
    usePlanActivitiesStore.getState().add(kayaking)
    usePlanActivitiesStore.getState().add(museum)
    renderActivitySelection()
    await openCategories()
    const kayakingGroup = within(
      screen.getByRole("group", { name: "Kayaking" }),
    )
    const museumGroup = within(screen.getByRole("group", { name: "Museum" }))
    const user = userEvent.setup()
    // Opened without moving focus, so the walk below still starts at the top (feature 018 FR-001).
    const advancedSettings = await openAdvancedSettings("Kayaking")

    const expected = [
      screen.getByRole("link", { name: "Skip to main content" }),
      screen.getByRole("link", { name: "Home" }),
      screen.getByRole("link", { name: "Create plan" }),
      screen.getByRole("link", { name: "Log in" }),
      screen.getByRole("link", { name: "Register" }),
      screen.getByRole("link", { name: "Plan setup" }),
      screen.getByRole("link", { name: "Back" }),
      screen.getByRole("button", { name: "Activity categories" }),
      screen.getByRole("button", { name: "Add Kayaking" }),
      screen.getByRole("button", { name: "Add Museum" }),
      kayakingGroup.getByLabelText("Duration (h)"),
      kayakingGroup.getByRole("checkbox", { name: "Requires daylight" }),
      advancedSettings,
      kayakingGroup.getByLabelText("Max wind (m/s)"),
      kayakingGroup.getByLabelText("Max rain (mm/h)"),
      kayakingGroup.getByLabelText("Min temperature (°C)"),
      kayakingGroup.getByLabelText("Max temperature (°C)"),
      screen.getByRole("button", { name: "Remove Kayaking" }),
      museumGroup.getByLabelText("Duration (h)"),
      museumGroup.getByRole("checkbox", { name: "Requires daylight" }),
      screen.getByRole("button", { name: "Remove Museum" }),
      screen.getByRole("button", { name: "Continue" }),
    ]
    for (const element of expected) {
      await user.tab()
      expect(element).toHaveFocus()
    }
  })

  it("adds, edits, removes and continues with the keyboard only", async () => {
    const { requests } = renderActivitySelection()
    const addKayaking = await screen.findByRole("button", {
      name: "Add Kayaking",
    })
    const user = userEvent.setup()

    addKayaking.focus()
    await user.keyboard("{Enter}")
    expect(addKayaking).toHaveFocus()
    await user.tab()
    await user.keyboard(" ")
    expect(screen.getByRole("group", { name: "Museum" })).toBeInTheDocument()

    await user.tab()
    const duration = within(
      screen.getByRole("group", { name: "Kayaking" }),
    ).getByLabelText("Duration (h)")
    expect(duration).toHaveFocus()
    await user.keyboard("3")
    expect(duration).toHaveValue("3")

    // Requires daylight, then Advanced settings, opened with Enter (feature 018 FR-003).
    await user.tab()
    await user.tab()
    const advancedSettings = screen.getByRole("button", {
      name: "Advanced settings, Kayaking",
    })
    expect(advancedSettings).toHaveFocus()
    await user.keyboard("{Enter}")
    expect(advancedSettings).toHaveAttribute("aria-expanded", "true")
    await user.tab()
    expect(screen.getByLabelText("Max wind (m/s)")).toHaveFocus()

    // The other three limits and Remove Kayaking, then Museum's two fields.
    for (let press = 0; press < 6; press++) {
      await user.tab()
    }
    const removeMuseum = screen.getByRole("button", { name: "Remove Museum" })
    await user.tab()
    expect(removeMuseum).toHaveFocus()
    await user.keyboard("{Enter}")
    expect(screen.queryByRole("group", { name: "Museum" })).toBeNull()
    expect(
      screen.getByRole("heading", { level: 3, name: "Kayaking" }),
    ).toHaveFocus()

    // From the heading: Duration, Requires daylight, Advanced settings (still open), the four limits and
    // Remove Kayaking.
    for (let press = 0; press < 8; press++) {
      await user.tab()
    }
    await user.tab()
    expect(screen.getByRole("button", { name: "Continue" })).toHaveFocus()
    await user.keyboard("{Enter}")

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Places and forecast",
      }),
    ).toBeInTheDocument()
    expect(
      requests.filter((sent) => sent.path === "/api/plan-activities/check"),
    ).toHaveLength(1)
  })
})

describe("keyboard use of the Places and forecast page", () => {
  const saturday = "Saturday 7 November 2026"
  const sunday = "Sunday 8 November 2026"

  // A checked setup of two dates and checked Kayaking and Museum, as Continue on step 2 leaves them.
  function acceptPlan() {
    usePlanSetupStore.getState().setChecked({
      location: kaunas,
      dates: ["2026-11-07", "2026-11-08"],
      maxTravelDistanceKm: 30,
    })
    const activities = usePlanActivitiesStore.getState()
    activities.add(kayaking)
    activities.add(museum)
    const [first, second] = usePlanActivitiesStore.getState().activities
    activities.setChecked([
      checkedFrom(kayaking, first.id),
      checkedFrom(museum, second.id),
    ])
  }

  function checkedFrom(category: PlanCategory, id: string) {
    return {
      id,
      categoryId: category.id,
      name: category.name,
      type: category.type,
      durationHours: category.defaultDurationHours,
      requiresDaylight: category.requiresDaylight,
      maxWindMs: category.maxWindMs,
      maxRainMmPerHour: category.maxRainMmPerHour,
      minTemperatureC: category.minTemperatureC,
      maxTemperatureC: category.maxTemperatureC,
    }
  }

  // The activity's "View on map" links, one per place.
  function mapLinks(activity: string) {
    return within(screen.getByRole("region", { name: activity })).getAllByRole(
      "link",
      { name: /View on map/ },
    )
  }

  function detailsButton(action: "Show" | "Hide", activity: string) {
    return screen.getByRole("button", {
      name: `${action} forecast details, ${activity}`,
    })
  }

  function showButton(date: string, activity: string) {
    return screen.getByRole("button", {
      name: `Show hours for ${date}, ${activity}`,
    })
  }

  it("reaches the skip link, the navigation, the progress links, each activity's map links, details and 'Show hours' buttons in order, then Back", async () => {
    acceptPlan()
    routeFetch({
      ...forecastRoutes,
      ...placesRoutes,
      "GET /api/auth/me": () => jsonResponse(401),
    })
    const user = userEvent.setup()
    renderApp("/plan/places")
    await screen.findByText("Forecast updated at 14:05")
    const kayakingPlaces = await openPlaces("Kayaking", user)
    const museumPlaces = await openPlaces("Museum", user)
    await user.click(detailsButton("Show", "Kayaking"))
    await user.click(detailsButton("Show", "Museum"))
    // Start again from the top of the page.
    ;(document.activeElement as HTMLElement).blur()

    const expected = [
      screen.getByRole("link", { name: "Skip to main content" }),
      screen.getByRole("link", { name: "Home" }),
      screen.getByRole("link", { name: "Create plan" }),
      screen.getByRole("link", { name: "Log in" }),
      screen.getByRole("link", { name: "Register" }),
      screen.getByRole("link", { name: "Plan setup" }),
      screen.getByRole("link", { name: "Activities" }),
      kayakingPlaces,
      ...mapLinks("Kayaking"),
      detailsButton("Hide", "Kayaking"),
      showButton(saturday, "Kayaking"),
      showButton(sunday, "Kayaking"),
      museumPlaces,
      ...mapLinks("Museum"),
      detailsButton("Hide", "Museum"),
      showButton(saturday, "Museum"),
      showButton(sunday, "Museum"),
      screen.getByRole("button", { name: "Generate schedule" }),
      screen.getByRole("link", { name: "Back" }),
    ]
    for (const element of expected) {
      await user.tab()
      expect(element).toHaveFocus()
    }
  })

  it("opens and closes the hours with Enter and Space", async () => {
    acceptPlan()
    routeFetch({
      ...forecastRoutes,
      ...placesRoutes,
      "GET /api/auth/me": () => jsonResponse(401),
    })
    const user = userEvent.setup()
    renderApp("/plan/places")
    await screen.findByText("Forecast updated at 14:05")
    await user.click(detailsButton("Show", "Kayaking"))

    showButton(saturday, "Kayaking").focus()
    await user.keyboard("{Enter}")
    expect(
      screen.getByRole("table", { name: `Hours for Kayaking on ${saturday}` }),
    ).toBeInTheDocument()
    const hide = screen.getByRole("button", {
      name: `Hide hours for ${saturday}, Kayaking`,
    })
    expect(hide).toHaveFocus()

    await user.keyboard(" ")
    expect(
      screen.queryByRole("table", { name: /^Hours for/ }),
    ).not.toBeInTheDocument()
    expect(showButton(saturday, "Kayaking")).toHaveFocus()
  })

  it("reaches Retry after an error and loads again with the keyboard", async () => {
    acceptPlan()
    let failing = true
    routeFetch({
      "POST /api/plan-forecast": (request) =>
        failing
          ? jsonResponse(500)
          : forecastRoutes["POST /api/plan-forecast"](request),
      ...placesRoutes,
      "GET /api/auth/me": () => jsonResponse(401),
    })
    const user = userEvent.setup()
    renderApp("/plan/places")
    await screen.findByText("Error: Something went wrong. Try again.")

    // The progress links come before the status region with Retry.
    screen.getByRole("link", { name: "Activities" }).focus()
    await user.tab()
    expect(screen.getByRole("button", { name: "Retry" })).toHaveFocus()

    failing = false
    await user.keyboard("{Enter}")
    expect(
      await screen.findByText("Forecast updated at 14:05"),
    ).toBeInTheDocument()
  })
})

describe("keyboard use of the places and the overview", () => {
  async function renderStep() {
    acceptKayakingAndMuseum()
    routeFetch(placesStepRoutes())
    renderApp("/plan/places")
    await screen.findByRole("table", { name: "Plan overview" })
  }

  it("reaches each map link, Remove, Change activity and each details button in page order", async () => {
    const user = userEvent.setup()
    await renderStep()
    screen.getByRole("heading", { level: 2, name: "Kayaking" }).focus()

    // The places start closed: the toggle comes first and Enter opens it (feature 018 FR-006).
    await user.tab()
    const kayakingPlaces = screen.getByRole("button", {
      name: "Places (2), Kayaking",
    })
    expect(kayakingPlaces).toHaveFocus()
    expect(
      screen.queryByRole("link", { name: /View on map/ }),
    ).not.toBeInTheDocument()
    await user.keyboard("{Enter}")
    expect(kayakingPlaces).toHaveAttribute("aria-expanded", "true")

    const expected = [
      screen.getByRole("link", {
        name: "View on map, Nemuno slipway (opens in a new tab)",
      }),
      screen.getByRole("link", {
        name: "View on map, Lampėdžių valčių nuleidimo vieta (opens in a new tab)",
      }),
      screen.getByRole("button", { name: "Show forecast details, Kayaking" }),
      screen.getByRole("button", { name: "Remove, Museum" }),
      screen.getByRole("button", { name: "Change activity, Museum" }),
      screen.getByRole("button", { name: "Show forecast details, Museum" }),
      screen.getByRole("button", { name: "Generate schedule" }),
      screen.getByRole("link", { name: "Back" }),
    ]
    for (const element of expected) {
      await user.tab()
      expect(element).toHaveFocus()
    }
  })

  it("opens the forecast details with Enter and closes them with Space", async () => {
    const user = userEvent.setup()
    await renderStep()

    screen
      .getByRole("button", { name: "Show forecast details, Kayaking" })
      .focus()
    await user.keyboard("{Enter}")

    const hide = screen.getByRole("button", {
      name: "Hide forecast details, Kayaking",
    })
    expect(hide).toHaveFocus()
    expect(
      screen.getByRole("heading", {
        level: 3,
        name: "Saturday 7 November 2026",
      }),
    ).toBeInTheDocument()

    await user.keyboard(" ")

    expect(
      screen.queryByRole("heading", {
        level: 3,
        name: "Saturday 7 November 2026",
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Show forecast details, Kayaking" }),
    ).toHaveFocus()
  })

  it("removes an activity with Enter and lands on the remaining activity's heading", async () => {
    const user = userEvent.setup()
    await renderStep()

    screen.getByRole("button", { name: "Remove, Museum" }).focus()
    await user.keyboard("{Enter}")

    expect(
      screen.queryByRole("region", { name: "Museum" }),
    ).not.toBeInTheDocument()
    // Museum was last, so focus moves to the previous activity.
    expect(
      screen.getByRole("heading", { level: 2, name: "Kayaking" }),
    ).toHaveFocus()
  })
})

describe("keyboard use of the schedule overview", () => {
  function acceptPlan() {
    usePlanSetupStore.getState().setChecked({
      location: {
        id: 598316,
        name: "Kaunas",
        area: "Kaunas County",
        latitude: 54.90156,
        longitude: 23.90909,
      },
      dates: ["2026-11-15"],
      maxTravelDistanceKm: 30,
    })
    usePlanActivitiesStore.getState().setChecked([
      {
        id: "a",
        categoryId: "cat-k",
        name: "Kayaking",
        type: "Outdoor",
        durationHours: 2,
        requiresDaylight: true,
        maxWindMs: 8,
        maxRainMmPerHour: 0.5,
        minTemperatureC: 15,
        maxTemperatureC: 35,
      },
    ])
  }

  it("reaches the skip link, the navigation, the progress links and Back in page order", async () => {
    acceptPlan()
    routeFetch({
      "GET /api/auth/me": () => jsonResponse(401),
      "POST /api/plan-schedule": () =>
        jsonResponse(200, {
          generatedScheduleId: null,
          scheduled: [],
          unscheduled: [],
          travel: { maxDistanceKm: 30, tripsOverLimit: 0 },
        }),
    })
    const user = userEvent.setup()
    renderApp("/plan/schedule")
    await screen.findByRole("heading", { level: 1, name: "Schedule overview" })
    ;(document.activeElement as HTMLElement).blur()

    const expected = [
      screen.getByRole("link", { name: "Skip to main content" }),
      screen.getByRole("link", { name: "Home" }),
      screen.getByRole("link", { name: "Create plan" }),
      screen.getByRole("link", { name: "Log in" }),
      screen.getByRole("link", { name: "Register" }),
      screen.getByRole("link", { name: "Plan setup" }),
      screen.getByRole("link", { name: "Activities" }),
      screen.getByRole("link", { name: "Places and forecast" }),
      screen.getByRole("link", { name: "Back" }),
    ]
    for (const element of expected) {
      await user.tab()
      expect(element).toHaveFocus()
    }
  })

  it("adds no tab stops for the travel information: only Save plan comes between the progress links and Back", async () => {
    const entry = {
      date: "2026-11-15",
      endTime: "12:00",
      place: {
        name: "Slipway",
        latitude: 54.89,
        longitude: 23.93,
        distanceKm: 3.4,
        area: "Kaunas",
      },
      weather: {
        temperatureC: 18.5,
        rainMmPerHour: 0.2,
        windMs: 3.1,
        isIndoor: false,
      },
    }
    acceptPlan()
    routeFetch({
      "GET /api/auth/me": () => jsonResponse(401),
      "POST /api/plan-schedule": () =>
        jsonResponse(200, {
          generatedScheduleId: "6f1c2a8e-3b7d-4e55-9a10-0c4f2d9b7e31",
          scheduled: [
            {
              ...entry,
              activityName: "Kayaking",
              startTime: "08:00",
              travel: null,
            },
            {
              ...entry,
              activityName: "Picnic",
              startTime: "13:00",
              travel: {
                fromPlaceName: "Slipway",
                distanceKm: 42,
                overLimit: true,
              },
            },
          ],
          unscheduled: [],
          travel: { maxDistanceKm: 30, tripsOverLimit: 1 },
        }),
    })
    const user = userEvent.setup()
    renderApp("/plan/schedule")
    await screen.findByText(/Travel: ✗/)
    screen.getByRole("link", { name: "Places and forecast" }).focus()

    // The Visitor's Save plan button (feature 010 spec User Story 2) is the only stop after the schedule.
    await user.tab()
    expect(screen.getByRole("button", { name: "Save plan" })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole("link", { name: "Back" })).toHaveFocus()
  })

  it("reaches the Retry button after an error", async () => {
    acceptPlan()
    routeFetch({
      "GET /api/auth/me": () => jsonResponse(401),
      "POST /api/plan-schedule": () => jsonResponse(500),
    })
    const user = userEvent.setup()
    renderApp("/plan/schedule")

    await screen.findByRole("alert")
    screen.getByRole("link", { name: "Places and forecast" }).focus()
    await user.tab()
    expect(screen.getByRole("button", { name: "Retry" })).toHaveFocus()
  })
})

// Feature 010 spec User Story 7: the Save plan form and My plans with the keyboard only.
describe("keyboard use of saved plans", () => {
  it("opens the form, moves through the field, Save and Cancel, and submits with Enter", async () => {
    acceptMuseumPlan()
    const { requests } = routeFetch({
      ...savedPlanRoutes(),
      "POST /api/plans": () => jsonResponse(201, savedPlanSummaries(1)[0]),
    })
    const user = userEvent.setup()
    renderApp("/plan/schedule")
    const savePlan = await screen.findByRole("button", { name: "Save plan" })
    savePlan.focus()

    await user.keyboard("{Enter}")
    const field = screen.getByLabelText("Plan name")
    expect(field).toHaveFocus()
    await user.tab()
    expect(screen.getByRole("button", { name: "Save" })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus()

    await user.click(field)
    await user.keyboard("Weekend{Enter}")

    expect(
      await screen.findByText(/✓ Success: Plan saved\./),
    ).toBeInTheDocument()
    expect(
      requests.filter((request) => request.path === "/api/plans"),
    ).toHaveLength(1)
  })

  it("closes the form with Escape and returns focus to Save plan", async () => {
    acceptMuseumPlan()
    routeFetch(savedPlanRoutes())
    const user = userEvent.setup()
    renderApp("/plan/schedule")
    const savePlan = await screen.findByRole("button", { name: "Save plan" })
    savePlan.focus()
    await user.keyboard("{Enter}")

    await user.keyboard("{Escape}")

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Save plan" })).toHaveFocus(),
    )
  })

  // Each row's actions follow its Open link (feature 011 FR-019).
  it("reaches each plan's Open link and actions on My plans in order", async () => {
    routeFetch(savedPlanRoutes(savedPlanSummaries(3)))
    const user = userEvent.setup()
    renderApp("/plans")
    await screen.findByRole("table", { name: "Your saved plans" })
    // Log out is the last stop before the page content.
    screen.getByRole("button", { name: "Log out" }).focus()

    for (const index of [1, 2, 3]) {
      await user.tab()
      expect(
        screen.getByRole("link", { name: `Open Plan ${index}` }),
      ).toHaveFocus()
      await user.tab()
      expect(
        screen.getByRole("button", { name: `Duplicate Plan ${index}` }),
      ).toHaveFocus()
      await user.tab()
      expect(
        screen.getByRole("button", { name: `Delete Plan ${index}` }),
      ).toHaveFocus()
    }
  })
})

// Feature 011 User Story 6: plan management with the keyboard only.
describe("keyboard use of plan management", () => {
  it("duplicates, then deletes through the dialog, on My plans", async () => {
    const plans = savedPlanSummaries(2)
    const copy = { ...plans[0], id: "plan-copy", name: "Copy of Plan 1" }
    routeFetch({
      ...savedPlanRoutes(plans),
      "POST /api/plans/plan-1/copies": () => jsonResponse(201, copy),
      "DELETE /api/plans/plan-copy": () => jsonResponse(204),
    })
    const user = userEvent.setup()
    renderApp("/plans")
    const duplicate = await screen.findByRole("button", {
      name: "Duplicate Plan 1",
    })
    duplicate.focus()

    await user.keyboard("{Enter}")
    expect(await screen.findByText("Plan duplicated.")).toBeInTheDocument()

    screen.getByRole("button", { name: "Delete Copy of Plan 1" }).focus()
    await user.keyboard("{Enter}")
    const dialog = screen.getByRole("dialog")
    await user.tab()
    expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus()
    await user.tab()
    expect(within(dialog).getByRole("button", { name: "Delete" })).toHaveFocus()
    await user.keyboard("{Enter}")

    expect(await screen.findByText("Plan deleted.")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open Plan 1" })).toHaveFocus()
  })

  it("renames with an error and a fix", async () => {
    routeFetch({
      ...savedPlanRoutes(),
      [`PUT /api/plans/${savedPlanId}/name`]: () =>
        jsonResponse(200, { ...savedPlanSummaries(1)[0], name: "Kaunas trip" }),
    })
    const user = userEvent.setup()
    renderApp(`/plans/${savedPlanId}`)
    ;(await screen.findByRole("button", { name: "Rename" })).focus()

    await user.keyboard("{Enter}")
    const field = screen.getByLabelText("Plan name")
    expect(field).toHaveFocus()
    await user.keyboard("{Control>}a{/Control}{Backspace}{Enter}")
    expect(screen.getByText(/Enter a plan name\./)).toBeInTheDocument()
    expect(field).toHaveFocus()
    await user.keyboard("Kaunas trip{Enter}")

    expect(
      await screen.findByText("✓ Success: Plan renamed."),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Rename" })).toHaveFocus()
  })

  it("starts editing and cancels it", async () => {
    routeFetch({
      ...savedPlanRoutes(),
      "GET /api/plan-setup/period": () =>
        jsonResponse(200, {
          firstDate: "2026-11-14",
          lastDate: "2026-11-20",
          maxDates: 7,
        }),
    })
    const user = userEvent.setup()
    renderApp(`/plans/${savedPlanId}`)
    ;(await screen.findByRole("button", { name: "Edit plan" })).focus()

    await user.keyboard("{Enter}")
    const cancel = await screen.findByRole("button", { name: "Cancel editing" })
    cancel.focus()
    await user.keyboard("{Enter}")

    expect(
      await screen.findByRole("heading", { level: 1, name: longPlanName }),
    ).toBeInTheDocument()
    expect(usePlanEditStore.getState().edit).toBeNull()
  })
})

// Feature 012 User Story 7: the plan check by keyboard only.
describe("keyboard use of the plan check", () => {
  it("reaches each problem link in order and moves focus to its schedule entry with Enter", async () => {
    routeFetch(twoProblemRoutes())
    const user = userEvent.setup()
    renderApp(`/plans/${savedPlanId}`)
    const region = await screen.findByRole("region", { name: "Plan check" })
    const links = await within(region).findAllByRole("link")
    // Delete is the last of the plan's actions, just before the plan check.
    screen.getByRole("button", { name: `Delete ${longPlanName}` }).focus()

    await user.tab()
    expect(links[0]).toHaveFocus()
    await user.tab()
    expect(links[1]).toHaveFocus()
    await user.keyboard("{Enter}")

    expect(document.getElementById("scheduled-entry-0")).toHaveFocus()
  })

  it("puts Recalculate between Edit plan and Rename, and checks again with Enter", async () => {
    const { requests } = routeFetch(savedPlanRoutes())
    const user = userEvent.setup()
    renderApp(`/plans/${savedPlanId}`)
    await screen.findByText(
      "✓ No problems found. Your plan fits the current forecast.",
    )
    screen.getByRole("button", { name: "Edit plan" }).focus()

    await user.tab()
    const recalculate = screen.getByRole("button", { name: "Recalculate" })
    expect(recalculate).toHaveFocus()
    await user.keyboard("{Enter}")

    await waitFor(() =>
      expect(
        requests.filter(
          (request) => request.path === `/api/plans/${savedPlanId}/check`,
        ),
      ).toHaveLength(2),
    )
    await waitFor(() => expect(recalculate).toHaveFocus())
    await user.tab()
    expect(screen.getByRole("button", { name: "Rename" })).toHaveFocus()
  })
})

// The User accounts page by keyboard (feature 014 spec User Story 5 scenarios 1 and 2, FR-018).
describe("keyboard use of the User accounts page", () => {
  function stubAccounts() {
    return routeFetch({
      "GET /api/auth/me": () =>
        jsonResponse(200, routeSignedInUser("Administrator")),
      "GET /api/admin/accounts": () =>
        jsonResponse(200, accountList([activeUser, suspendedUser])),
      [`PUT /api/admin/accounts/${suspendedUser.id}/status`]: () =>
        jsonResponse(200, withStatus(suspendedUser, "Active")),
    })
  }

  it("reaches the skip link, the navigation, the search and each account's button in that order", async () => {
    stubAccounts()
    const user = userEvent.setup()
    renderApp("/admin/users")
    await screen.findByRole("button", { name: "Reactivate bob@example.com" })

    const expected = [
      screen.getByRole("link", { name: "Skip to main content" }),
      screen.getByRole("link", { name: "Home" }),
      screen.getByRole("link", { name: "Service status" }),
      screen.getByRole("link", { name: "Categories" }),
      screen.getByRole("link", { name: "Users" }),
      screen.getByRole("button", { name: "Log out" }),
      screen.getByLabelText("Search by email"),
      screen.getByRole("button", { name: "Search" }),
      screen.getByRole("button", { name: "Suspend ana@example.com" }),
      screen.getByRole("button", { name: "Reactivate bob@example.com" }),
    ]
    for (const element of expected) {
      await user.tab()
      expect(element).toHaveFocus()
    }
  })

  it("keeps Tab inside the suspend dialog, closes it with Escape and returns focus", async () => {
    const { requests } = stubAccounts()
    const user = userEvent.setup()
    renderApp("/admin/users")
    const suspend = await screen.findByRole("button", {
      name: "Suspend ana@example.com",
    })

    suspend.focus()
    await user.keyboard("{Enter}")
    const dialog = screen.getByRole("dialog")
    const confirm = within(dialog).getByRole("button", { name: "Suspend" })
    const cancel = within(dialog).getByRole("button", { name: "Cancel" })
    expect(confirm).toHaveFocus()
    await user.tab()
    expect(cancel).toHaveFocus()
    await user.tab()
    expect(confirm).toHaveFocus()
    await user.tab({ shift: true })
    expect(cancel).toHaveFocus()
    await user.keyboard("{Escape}")

    expect(screen.queryByRole("dialog")).toBeNull()
    expect(suspend).toHaveFocus()
    expect(requests.filter((request) => request.method === "PUT")).toEqual([])
  })

  it("reactivates with Enter", async () => {
    const { requests } = stubAccounts()
    const user = userEvent.setup()
    renderApp("/admin/users")
    const reactivate = await screen.findByRole("button", {
      name: "Reactivate bob@example.com",
    })

    reactivate.focus()
    await user.keyboard("{Enter}")

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Suspend bob@example.com" }),
      ).toHaveFocus(),
    )
    expect(requests.filter((request) => request.method === "PUT")).toHaveLength(
      1,
    )
  })
})

// The Account page and its dialog by keyboard only (feature 016 spec FR-012, User Story 3).
describe("keyboard use of the Account page", () => {
  function stubAccount() {
    let deleted = false
    return routeFetch({
      "GET /api/auth/me": () =>
        deleted ? jsonResponse(401) : jsonResponse(200, routeSignedInUser()),
      "GET /api/plans": () => jsonResponse(200, []),
      "POST /api/account/delete": () => {
        deleted = true
        return jsonResponse(204)
      },
    })
  }

  it("reaches Delete account after the navigation and opens the dialog with Enter", async () => {
    stubAccount()
    const user = userEvent.setup()
    renderApp("/account")
    const open = await screen.findByRole("button", { name: "Delete account" })

    const expected = [
      screen.getByRole("link", { name: "Skip to main content" }),
      screen.getByRole("link", { name: "Home" }),
      screen.getByRole("link", { name: "Create plan" }),
      screen.getByRole("link", { name: "My plans" }),
      screen.getByRole("link", { name: "Account" }),
      screen.getByRole("button", { name: "Log out" }),
      open,
    ]
    for (const element of expected) {
      await user.tab()
      expect(element).toHaveFocus()
    }
    await user.keyboard("{Enter}")

    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(screen.getByLabelText("Password")).toHaveFocus()
  })

  it("keeps Tab inside the dialog, closes it with Escape and returns focus", async () => {
    const { requests } = stubAccount()
    const user = userEvent.setup()
    renderApp("/account")
    const open = await screen.findByRole("button", { name: "Delete account" })
    open.focus()
    await user.keyboard("{Enter}")
    const dialog = screen.getByRole("dialog")
    const field = within(dialog).getByLabelText("Password")
    const confirm = within(dialog).getByRole("button", {
      name: "Delete account",
    })
    const cancel = within(dialog).getByRole("button", { name: "Cancel" })

    expect(field).toHaveFocus()
    await user.tab()
    expect(confirm).toHaveFocus()
    await user.tab()
    expect(cancel).toHaveFocus()
    await user.tab()
    expect(field).toHaveFocus()
    await user.tab({ shift: true })
    expect(cancel).toHaveFocus()
    await user.keyboard("{Escape}")

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(open).toHaveFocus()
    expect(requests.some((request) => request.method === "POST")).toBe(false)
  })

  it("deletes the account with the password and Enter", async () => {
    stubAccount()
    const user = userEvent.setup()
    renderApp("/account")
    const open = await screen.findByRole("button", { name: "Delete account" })
    open.focus()
    await user.keyboard("{Enter}")

    await user.keyboard("Password123!{Enter}")

    expect(
      await screen.findByText("✓ Success: Your account has been deleted."),
    ).toBeInTheDocument()
  })
})

// The Service status page (feature 015 User Story 5, spec FR-016).
describe("Service status keyboard use", () => {
  it("reaches Check again with Tab, runs it with Enter and keeps focus on it after the check", async () => {
    let answer: (response: Response) => void = () => {}
    let calls = 0
    const { requests } = routeFetch(
      serviceStatusRoutes({
        [statusRoute]: () => {
          calls += 1
          return calls === 1
            ? jsonResponse(200, oneUnavailable)
            : new Promise<Response>((resolve) => {
                answer = resolve
              })
        },
      }),
    )
    const user = userEvent.setup()
    renderApp("/admin/status")
    await screen.findByRole("table", { name: "External services" })
    await screen.findByRole("table", { name: "Recent service errors" })
    const checkAgain = screen.getByRole("button", { name: "Check again" })

    // Skip link, Home, Service status, Categories, Users, Log out, then Check again.
    for (let step = 0; step < 7; step++) {
      await user.tab()
    }
    expect(checkAgain).toHaveFocus()
    await user.keyboard("{Enter}")

    expect(checkAgain).toHaveAttribute("aria-disabled", "true")
    expect(checkAgain).toHaveFocus()
    answer(jsonResponse(200, oneUnavailable))
    await waitFor(() =>
      expect(checkAgain).toHaveAttribute("aria-disabled", "false"),
    )
    expect(checkAgain).toHaveFocus()
    expect(
      requests.filter(
        (request) => request.path === "/api/admin/service-status",
      ),
    ).toHaveLength(2)
  })

  it("reaches Retry with Tab and runs it with Enter", async () => {
    let fail = true
    routeFetch(
      serviceStatusRoutes({
        [statusRoute]: () =>
          fail ? jsonResponse(500, {}) : jsonResponse(200, oneUnavailable),
      }),
    )
    const user = userEvent.setup()
    renderApp("/admin/status")
    const services = await screen.findByRole("region", { name: "Services" })
    const retry = await within(services).findByRole("button", { name: "Retry" })
    await screen.findByRole("table", { name: "Recent service errors" })

    // Skip link, Home, Service status, Categories, Users, Log out, then Retry.
    for (let step = 0; step < 7; step++) {
      await user.tab()
    }
    expect(retry).toHaveFocus()
    fail = false
    await user.keyboard("{Enter}")

    expect(
      await screen.findByRole("table", { name: "External services" }),
    ).toBeInTheDocument()
  })
})

// Alternatives on the plan page by keyboard only (feature 013 spec FR-019, User Story 5).
describe("keyboard use of the alternatives", () => {
  function entry() {
    return document.getElementById("scheduled-entry-0")!
  }

  it("reaches Accept and Reject with Tab, rejects with Space and accepts with Enter", async () => {
    const { requests } = routeFetch(alternativesRoutes([morning, sunday]))
    const user = userEvent.setup()
    renderApp(`/plans/${alternativesPlan.id}`)
    const acceptMorning = await screen.findByRole("button", {
      name: "Accept Cycling, Sat 21 Nov 07:00–09:30",
    })
    entry().focus()

    await user.tab()
    expect(acceptMorning).toHaveFocus()
    await user.tab()
    expect(
      screen.getByRole("button", {
        name: "Reject Cycling, Sat 21 Nov 07:00–09:30",
      }),
    ).toHaveFocus()
    await user.keyboard(" ")

    // The rejected row is gone; focus moves to the next alternative's Accept.
    const acceptSunday = screen.getByRole("button", {
      name: "Accept Cycling, Sun 22 Nov 10:00–12:30",
    })
    expect(acceptSunday).toHaveFocus()
    await user.keyboard("{Enter}")

    await waitFor(() => expect(entry()).toHaveFocus())
    expect(
      requests.filter((request) => request.path.endsWith("/move")),
    ).toHaveLength(1)
  })

  it("reaches Keep and Remove from schedule with Tab, keeps with Enter and removes with Space", async () => {
    const { requests } = routeFetch(alternativesRoutes([]))
    const user = userEvent.setup()
    renderApp(`/plans/${alternativesPlan.id}`)
    const group = await screen.findByRole("group", {
      name: "Alternatives for Cycling",
    })
    entry().focus()

    await user.tab()
    expect(
      within(group).getByRole("button", { name: "Keep Cycling" }),
    ).toHaveFocus()
    await user.keyboard("{Enter}")

    expect(entry()).toHaveFocus()
    await user.tab()
    await user.tab()
    expect(
      within(group).getByRole("button", {
        name: "Remove Cycling from schedule",
      }),
    ).toHaveFocus()
    await user.keyboard(" ")

    const heading = await screen.findByRole("heading", {
      name: "Could not be scheduled",
    })
    await waitFor(() => expect(heading).toHaveFocus())
    expect(
      requests.filter((request) => request.path.endsWith("/remove")),
    ).toHaveLength(1)
  })
})
