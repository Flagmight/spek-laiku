import { screen, waitFor, within } from "@testing-library/react"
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
  signedInUser,
  stubFetch,
} from "./renderApp"
import { accountList, activeUser, suspendedUser } from "./adminAccountsFixtures"
import {
  errorsRoute,
  serviceStatusRoutes,
  statusRoute,
} from "./serviceStatusFixtures"
import {
  alternativesPlan,
  alternativesRoutes,
  morning,
  movedPlan,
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
  twoProblemLinkNames,
  twoProblemRoutes,
} from "./savedPlansFixtures"
import {
  daylightActivityForecast,
  forecastDay,
  forecastRoutes,
} from "./forecastFixtures"
import { planPlaces, placesRoutes } from "./placesFixtures"
import { acceptKayakingAndMuseum, placesStepRoutes } from "./placesStep"

function stubRegistration(answer: () => Promise<Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string) =>
      path === "/api/registration"
        ? answer()
        : Promise.resolve(jsonResponse(401)),
    ),
  )
}

// Texts linked to the element through aria-describedby, in order.
function descriptionsOf(element: HTMLElement) {
  return (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent)
}

async function fillForm(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText("Email"), "user@example.com")
  await user.type(screen.getByLabelText("Password"), "Password123!")
  await user.type(screen.getByLabelText("Confirm password"), "Password123!")
}

describe("Register page accessibility", () => {
  it("gives every field a visible label tied to its input", async () => {
    stubFetch(() => jsonResponse(401))
    renderApp("/register")

    expect(await screen.findByLabelText("Email")).toHaveAttribute(
      "type",
      "email",
    )
    expect(screen.getByLabelText("Password")).toHaveAttribute(
      "type",
      "password",
    )
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute(
      "type",
      "password",
    )
    for (const label of ["Email", "Password", "Confirm password"]) {
      expect(screen.getByText(label, { selector: "label" })).toBeVisible()
    }
  })

  it("shows the hint 'At least 8 characters.' under Password, linked to it", async () => {
    stubFetch(() => jsonResponse(401))
    renderApp("/register")

    const password = await screen.findByLabelText("Password")
    expect(descriptionsOf(password)).toEqual(["At least 8 characters."])
    expect(screen.getByText("At least 8 characters.")).toBeVisible()
    expect(descriptionsOf(screen.getByLabelText("Email"))).toEqual([])
    expect(descriptionsOf(screen.getByLabelText("Confirm password"))).toEqual(
      [],
    )
  })

  it("links both the hint and the error to Password, hint first", async () => {
    stubRegistration(() =>
      Promise.resolve(
        jsonResponse(400, {
          errors: { password: ["Password must be at least 8 characters."] },
        }),
      ),
    )
    const user = userEvent.setup()
    renderApp("/register")
    await fillForm(user)

    await user.click(screen.getByRole("button", { name: "Create account" }))

    const password = screen.getByLabelText("Password")
    await vi.waitFor(() =>
      expect(descriptionsOf(password)).toEqual([
        "At least 8 characters.",
        "Error: Password must be at least 8 characters.",
      ]),
    )
    expect(password).toHaveAttribute("aria-invalid", "true")
    expect(password).toHaveFocus()
  })

  it("announces the loading text in a status region without moving focus", async () => {
    stubRegistration(() => new Promise<Response>(() => {}))
    const user = userEvent.setup()
    renderApp("/register")
    await fillForm(user)
    const submit = screen.getByRole("button", { name: "Create account" })

    await user.click(submit)

    const status = screen
      .getAllByRole("status")
      .find((region) => region.textContent === "Creating your account…")
    expect(status).toBeDefined()
    expect(screen.getByLabelText("Email")).not.toHaveFocus()
    expect(document.activeElement).not.toBe(status)
  })

  it("announces the server error as an alert", async () => {
    stubRegistration(() => Promise.resolve(jsonResponse(500)))
    const user = userEvent.setup()
    renderApp("/register")
    await fillForm(user)

    await user.click(screen.getByRole("button", { name: "Create account" }))

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Error: Something went wrong. Try again.")
  })

  it("announces the error summary as an alert", async () => {
    stubRegistration(() =>
      Promise.resolve(
        jsonResponse(400, {
          errors: {
            email: ["Enter your email address."],
            passwordConfirmation: ["Confirm your password."],
          },
        }),
      ),
    )
    const user = userEvent.setup()
    renderApp("/register")

    await user.click(
      await screen.findByRole("button", { name: "Create account" }),
    )

    const summary = await screen.findByRole("alert", { name: "Error summary" })
    expect(within(summary).getAllByRole("link")).toHaveLength(2)
  })
})

describe("Log in page accessibility", () => {
  it("links each field's error to the field, so it is read after the label", async () => {
    stubFetch(() =>
      jsonResponse(400, {
        errors: {
          email: ["Enter your email address."],
          password: ["Enter your password."],
        },
      }),
    )
    const user = userEvent.setup()
    renderApp("/login")

    await user.click(await screen.findByRole("button", { name: "Log in" }))

    const email = screen.getByLabelText("Email")
    await vi.waitFor(() =>
      expect(descriptionsOf(email)).toEqual([
        "Error: Enter your email address.",
      ]),
    )
    expect(descriptionsOf(screen.getByLabelText("Password"))).toEqual([
      "Error: Enter your password.",
    ])
    expect(screen.getByText("Email", { selector: "label" })).toBeVisible()
    expect(screen.getByText("Password", { selector: "label" })).toBeVisible()
  })

  it("links the incorrect details message to both fields", async () => {
    stubFetch(() => jsonResponse(401, {}))
    const user = userEvent.setup()
    renderApp("/login")
    await user.type(await screen.findByLabelText("Email"), "user@example.com")
    await user.type(screen.getByLabelText("Password"), "Password123!")

    await user.click(screen.getByRole("button", { name: "Log in" }))

    await screen.findByRole("alert")
    for (const label of ["Email", "Password"]) {
      expect(descriptionsOf(screen.getByLabelText(label))).toEqual([
        "Error: Incorrect email or password.",
      ])
    }
  })
})

describe("Account Suspended page structure", () => {
  const suspendedUser = {
    email: "user@example.com",
    role: "Registered User",
    accountStatus: "Suspended",
  }

  it("has exactly one h1 and a tab title naming the page", async () => {
    stubFetch(() => jsonResponse(200, suspendedUser))
    document.title = ""
    renderApp("/account-suspended")

    const headings = await screen.findAllByRole("heading", { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent("Account suspended")
    await vi.waitFor(() =>
      expect(document.title).toBe("Account suspended - Spėk laiku"),
    )
  })
})

describe.each([
  ["/register", "Register", "Register - Spėk laiku"],
  ["/login", "Log in", "Log in - Spėk laiku"],
  ["/", "Spėk laiku", "Home - Spėk laiku"],
])("page structure of %s", (path, heading, title) => {
  it("has exactly one h1 and a tab title naming the page", async () => {
    stubFetch(() => jsonResponse(401))
    document.title = ""
    renderApp(path)

    const headings = await screen.findAllByRole("heading", { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent(heading)
    await vi.waitFor(() => expect(document.title).toBe(title))
  })

  it("makes 'Skip to main content' the first focusable item and moves focus to the main content", async () => {
    stubFetch(() => jsonResponse(401))
    const user = userEvent.setup()
    renderApp(path)
    await screen.findAllByRole("heading", { level: 1 })

    await user.tab()
    expect(
      screen.getByRole("link", { name: "Skip to main content" }),
    ).toHaveFocus()
    await user.keyboard("{Enter}")

    expect(screen.getByRole("main")).toHaveFocus()
  })
})

describe("Activity categories and Access denied page structure", () => {
  it.each([
    ["Administrator", "Activity categories"],
    ["Registered User", "Access denied"],
  ])(
    "for a %s has exactly one h1 and the tab title '%s - Spėk laiku'",
    async (role, heading) => {
      routeFetch({
        ...forecastRoutes,
        ...placesRoutes,
        "GET /api/auth/me": () => jsonResponse(200, signedInUser(role)),
        "GET /api/admin/categories": () => jsonResponse(200, []),
      })
      document.title = ""
      renderApp("/admin/categories")

      const headings = await screen.findAllByRole("heading", { level: 1 })
      expect(headings).toHaveLength(1)
      expect(headings[0]).toHaveTextContent(heading)
      await vi.waitFor(() =>
        expect(document.title).toBe(`${heading} - Spėk laiku`),
      )
    },
  )
})

describe("Activity categories form accessibility", () => {
  async function openOutdoorForm(save: () => Promise<Response>) {
    routeFetch({
      ...forecastRoutes,
      ...placesRoutes,
      "GET /api/auth/me": () =>
        jsonResponse(200, signedInUser("Administrator")),
      "GET /api/admin/categories": () => jsonResponse(200, []),
      "POST /api/admin/categories": save,
    })
    const user = userEvent.setup()
    renderApp("/admin/categories")
    await user.click(
      await screen.findByRole("button", { name: "Create category" }),
    )
    await user.click(screen.getByRole("radio", { name: "Outdoor" }))
    return user
  }

  it("gives every field a visible label tied to its input", async () => {
    await openOutdoorForm(() => new Promise<Response>(() => {}))
    const form = screen.getByRole("region", { name: "Create category" })

    const inputs = within(form).getAllByRole("textbox")
    expect(inputs).toHaveLength(7)
    for (const input of [
      ...inputs,
      ...within(form).getAllByRole("radio"),
      within(form).getByRole("checkbox"),
    ]) {
      const label =
        form.querySelector(`label[for="${input.id}"]`) ?? input.closest("label")
      expect(label).not.toBeNull()
      expect(label).toBeVisible()
      expect(label?.textContent?.trim()).not.toBe("")
    }
    expect(within(form).getByRole("group", { name: "Type" })).toBeVisible()
  })

  it.each([
    ["Default duration (h)", "0.5 to 12, in steps of 0.5"],
    ["Max wind (m/s)", "0 to 30"],
    ["Max rain (mm/h)", "0 to 20"],
    ["Min temperature (°C)", "-30 to 45"],
    ["Max temperature (°C)", "-30 to 45"],
  ])("links the range hint to %s", async (label, hint) => {
    await openOutdoorForm(() => new Promise<Response>(() => {}))

    expect(descriptionsOf(screen.getByLabelText(label))).toContain(hint)
  })

  it("announces saving in a status region and the server error as an alert", async () => {
    let respond: (response: Response) => void = () => {}
    const user = await openOutdoorForm(
      () => new Promise<Response>((resolve) => (respond = resolve)),
    )

    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(screen.getByText("Saving category…")).toHaveAttribute(
      "role",
      "status",
    )
    respond(jsonResponse(500))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Error: Something went wrong. Try again.",
    )
  })

  it("announces the list loading in a status region and a load error as an alert", async () => {
    let respond: (response: Response) => void = () => {}
    routeFetch({
      ...forecastRoutes,
      ...placesRoutes,
      "GET /api/auth/me": () =>
        jsonResponse(200, signedInUser("Administrator")),
      "GET /api/admin/categories": () =>
        new Promise<Response>((resolve) => (respond = resolve)),
    })
    renderApp("/admin/categories")

    expect(
      await screen.findByText("Loading activity categories…"),
    ).toHaveAttribute("role", "status")
    respond(jsonResponse(500))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Error: Activity categories could not be loaded.",
    )
  })
})

const planPeriod = {
  firstDate: "2026-11-04",
  lastDate: "2026-11-10",
  maxDates: 7,
}

const kaunasPlace = {
  id: 598316,
  name: "Kaunas",
  area: "Kaunas County",
  latitude: 54.90156,
  longitude: 23.90909,
}

// A visitor on Plan setup; Continue is refused with an error for every field.
function stubPlanSetup() {
  routeFetch({
    ...forecastRoutes,
    ...placesRoutes,
    "GET /api/auth/me": () => jsonResponse(401),
    "GET /api/plan-setup/period": () => jsonResponse(200, planPeriod),
    "GET /api/locations?query=Kaun": () =>
      jsonResponse(200, { locations: [kaunasPlace] }),
    "GET /api/plan-activities/categories": () =>
      jsonResponse(200, { categories: [], maxActivities: 10 }),
  })
}

describe("Plan setup and Activity selection page structure", () => {
  it.each([
    ["/plan/setup", "Plan setup"],
    ["/plan/activities", "Activity selection"],
    ["/plan/places", "Places and forecast"],
  ])(
    "%s has exactly one h1 and the tab title '%s - Spėk laiku'",
    async (page, heading) => {
      usePlanActivitiesStore.getState().setChecked([])
      usePlanSetupStore.getState().setChecked({
        location: kaunasPlace,
        dates: ["2026-11-07"],
        maxTravelDistanceKm: 30,
      })
      stubPlanSetup()
      document.title = ""
      renderApp(page)

      const headings = await screen.findAllByRole("heading", { level: 1 })
      expect(headings).toHaveLength(1)
      expect(headings[0]).toHaveTextContent(heading)
      await vi.waitFor(() =>
        expect(document.title).toBe(`${heading} - Spėk laiku`),
      )
    },
  )
})

const kayakingCategory: PlanCategory = {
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

const museumCategory: PlanCategory = {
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

const categoryAnswer = {
  categories: [kayakingCategory, museumCategory],
  maxActivities: 10,
}

type Answer = () => Response | Promise<Response>

describe("Activity selection accessibility", () => {
  function renderActivities(
    categories: Answer = () => jsonResponse(200, categoryAnswer),
    check: Answer = () => new Promise<Response>(() => {}),
  ) {
    usePlanSetupStore.getState().setChecked({
      location: kaunasPlace,
      dates: ["2026-11-07"],
      maxTravelDistanceKm: 30,
    })
    routeFetch({
      ...forecastRoutes,
      ...placesRoutes,
      "GET /api/auth/me": () => jsonResponse(401),
      "GET /api/plan-activities/categories": categories,
      "POST /api/plan-activities/check": check,
    })
    renderApp("/plan/activities")
  }

  function addBoth() {
    usePlanActivitiesStore.getState().add(kayakingCategory)
    usePlanActivitiesStore.getState().add(museumCategory)
  }

  it("makes every activity a group named after it", async () => {
    addBoth()
    usePlanActivitiesStore.getState().add(museumCategory)
    renderActivities()

    expect(
      await screen.findByRole("group", { name: "Kayaking" }),
    ).toBeInTheDocument()
    expect(screen.getByRole("group", { name: "Museum 1" })).toBeInTheDocument()
    expect(screen.getByRole("group", { name: "Museum 2" })).toBeInTheDocument()
  })

  it("gives every field a visible label tied to its input", async () => {
    addBoth()
    renderActivities()
    const group = within(await screen.findByRole("group", { name: "Kayaking" }))
    await openAdvancedSettings("Kayaking")

    for (const label of [
      "Duration (h)",
      "Requires daylight",
      "Max wind (m/s)",
      "Max rain (mm/h)",
      "Min temperature (°C)",
      "Max temperature (°C)",
    ]) {
      const input = group.getByLabelText(label)
      expect(
        document.querySelector(`label[for="${input.id}"]`),
      ).toHaveTextContent(label)
    }
  })

  it("names the activity in every Add and Remove button", async () => {
    addBoth()
    renderActivities()
    await openCategories()

    for (const name of [
      "Add Kayaking",
      "Add Museum",
      "Remove Kayaking",
      "Remove Museum",
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument()
    }
  })

  it("announces loading in a status region", async () => {
    renderActivities(() => new Promise<Response>(() => {}))

    expect(
      await screen.findByText("Loading activity categories…"),
    ).toHaveAttribute("role", "status")
  })

  it("announces added, removed and checking in status regions", async () => {
    const user = userEvent.setup()
    renderActivities()

    await user.click(
      await screen.findByRole("button", { name: "Add Kayaking" }),
    )
    expect(screen.getByText("Kayaking added.")).toHaveAttribute(
      "role",
      "status",
    )

    await user.click(screen.getByRole("button", { name: "Remove Kayaking" }))
    expect(screen.getByText("Kayaking removed.")).toHaveAttribute(
      "role",
      "status",
    )

    await user.click(screen.getByRole("button", { name: "Add Museum" }))
    await user.click(screen.getByRole("button", { name: "Continue" }))
    expect(screen.getByText("Checking your activities…")).toHaveAttribute(
      "role",
      "status",
    )
  })

  it("announces the category and server errors in alerts", async () => {
    addBoth()
    const user = userEvent.setup()
    renderActivities(
      () => jsonResponse(500),
      () => jsonResponse(500),
    )

    const categoriesError = await screen.findByText(
      "Error: Activity categories could not be loaded.",
    )
    expect(categoriesError).toHaveAttribute("role", "alert")

    await user.click(screen.getByRole("button", { name: "Continue" }))
    const serverError = await screen.findByText(
      "Error: Something went wrong. Try again.",
    )
    expect(serverError.closest('[role="alert"]')).not.toBeNull()
  })

  it("announces an empty plan in an alert", async () => {
    const user = userEvent.setup()
    renderActivities()
    await openCategories()

    await user.click(screen.getByRole("button", { name: "Continue" }))

    expect(
      screen.getByText("Error: Add at least one activity."),
    ).toHaveAttribute("role", "alert")
  })

  it("shows a refused value with words as well as colour", async () => {
    addBoth()
    const user = userEvent.setup()
    renderActivities(
      () => jsonResponse(200, categoryAnswer),
      () =>
        jsonResponse(400, {
          errors: {
            "activities[0].durationHours": ["Enter a duration."],
            "activities[1]": ["This activity is no longer available."],
          },
        }),
    )
    await openCategories()

    await user.click(screen.getByRole("button", { name: "Continue" }))

    const summary = await screen.findByRole("alert", { name: "Error summary" })
    expect(within(summary).getAllByRole("link")).toHaveLength(2)
    const kayaking = within(screen.getByRole("group", { name: "Kayaking" }))
    expect(kayaking.getByText("Error: Enter a duration.")).toBeInTheDocument()
    expect(kayaking.getByLabelText("Duration (h)")).toHaveAttribute(
      "aria-invalid",
      "true",
    )
    expect(
      within(screen.getByRole("group", { name: "Museum" })).getByText(
        "Error: This activity is no longer available.",
      ),
    ).toBeInTheDocument()
  })
})

describe("Plan setup accessibility", () => {
  it("gives every field a visible label tied to its input", async () => {
    stubPlanSetup()
    renderApp("/plan/setup")
    await screen.findByRole("heading", { level: 1, name: "Plan setup" })

    for (const label of ["Location", "Dates", "Maximum travel distance (km)"]) {
      const input = screen.getByLabelText(label, { selector: "input" })
      const visibleLabel = document.querySelector(`label[for="${input.id}"]`)
      expect(visibleLabel).toHaveTextContent(label)
    }
    // The same "Dates" label also names the group (feature 004 FR-021).
    const dates = screen.getByRole("group", { name: "Dates" })
    expect(dates).toContainElement(
      document.querySelector(
        `label[for="${screen.getByLabelText("Dates", { selector: "input" }).id}"]`,
      ),
    )
  })

  it("makes Location a combobox that points at its list and the highlighted place", async () => {
    stubPlanSetup()
    const user = userEvent.setup()
    renderApp("/plan/setup")
    const location = await screen.findByRole("combobox", { name: "Location" })
    expect(location).toHaveAttribute("aria-autocomplete", "list")
    expect(location).toHaveAttribute("aria-expanded", "false")
    expect(location).not.toHaveAttribute("aria-activedescendant")

    await user.click(location)
    await user.paste("Kaun")
    const listbox = await screen.findByRole("listbox", {
      name: "Location suggestions",
    })
    await user.keyboard("{ArrowDown}")

    expect(location).toHaveAttribute("aria-expanded", "true")
    expect(location).toHaveAttribute("aria-controls", listbox.id)
    const option = screen.getByRole("option", { selected: true })
    expect(location).toHaveAttribute("aria-activedescendant", option.id)
  })

  it("announces loading and counts in status regions", async () => {
    let answer: (response: Response) => void = () => {}
    routeFetch({
      ...forecastRoutes,
      ...placesRoutes,
      "GET /api/auth/me": () => jsonResponse(401),
      "GET /api/plan-setup/period": () =>
        new Promise<Response>((resolve) => (answer = resolve)),
    })
    usePlanSetupStore.getState().addDate("2026-11-07")
    renderApp("/plan/setup")

    expect(await screen.findByText("Loading available dates…")).toHaveAttribute(
      "role",
      "status",
    )
    answer(jsonResponse(200, planPeriod))
    expect(await screen.findByText("1 date added")).toBeInTheDocument()
    const dates = screen.getByRole("group", { name: "Dates" })
    expect(
      descriptionsOf(
        within(dates).getByLabelText("Dates", { selector: "input" }),
      ),
    ).toContain("1 date added")
  })

  it("ties each error to its field, marks the field invalid and starts it with 'Error: '", async () => {
    stubPlanSetup()
    const user = userEvent.setup()
    renderApp("/plan/setup")
    await vi.waitFor(() =>
      expect(
        screen.getByLabelText("Dates", { selector: "input" }),
      ).toBeEnabled(),
    )
    await user.clear(screen.getByLabelText("Maximum travel distance (km)"))
    await user.type(
      screen.getByLabelText("Maximum travel distance (km)"),
      "abc",
    )

    await user.click(screen.getByRole("button", { name: "Continue" }))

    const expectations: [string, string][] = [
      ["Location", "Error: Select a location in Lithuania from the list."],
      ["Dates", "Error: Add at least one date."],
      [
        "Maximum travel distance (km)",
        "Error: Enter a whole number between 1 and 200.",
      ],
    ]
    for (const [label, message] of expectations) {
      const field = screen.getByLabelText(label, { selector: "input" })
      expect(field).toHaveAttribute("aria-invalid", "true")
      expect(descriptionsOf(field)).toContain(message)
    }
    expect(
      screen.getByRole("alert", { name: "Error summary" }),
    ).toBeInTheDocument()
  })
})

describe("Places and forecast accessibility", () => {
  // A checked setup of one date and checked Kayaking, with one unsuitable hour in the forecast.
  function renderPlaces(answer: Answer = () => jsonResponse(200, forecast())) {
    usePlanSetupStore.getState().setChecked({
      location: kaunasPlace,
      dates: ["2026-11-07"],
      maxTravelDistanceKm: 30,
    })
    const activities = usePlanActivitiesStore.getState()
    activities.add(kayakingCategory)
    const [kayaking] = usePlanActivitiesStore.getState().activities
    activities.setChecked([
      {
        id: kayaking.id,
        categoryId: kayakingCategory.id,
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
    routeFetch({
      "GET /api/auth/me": () => jsonResponse(401),
      "POST /api/plan-forecast": answer,
      ...placesRoutes,
    })
    renderApp("/plan/places")
  }

  function forecast() {
    const day = forecastDay("2026-11-07")
    const activity = daylightActivityForecast([day])
    activity.days[0].hours[6] = {
      start: "12:00",
      suitable: false,
      reasons: ["Too windy: 9.0 m/s, maximum 8.0 m/s"],
    }
    return { updatedAt: "14:05", days: [day], activities: [activity] }
  }

  it("has one h1, an h2 per activity and an h3 per date in the open details", async () => {
    renderPlaces()
    const user = userEvent.setup()
    await screen.findByText("Forecast updated at 14:05")
    await user.click(
      screen.getByRole("button", { name: "Show forecast details, Kayaking" }),
    )

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    expect(
      screen.getByRole("heading", { level: 2, name: "Kayaking" }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", {
        level: 3,
        name: "Saturday 7 November 2026",
      }),
    ).toBeInTheDocument()
  })

  it("makes each activity a region named after it", async () => {
    renderPlaces()
    await screen.findByText("Forecast updated at 14:05")

    const region = screen.getByRole("region", { name: "Kayaking" })
    expect(region).toHaveTextContent("Suitable hours: 8 on 1 of 1 date.")
  })

  it.each([
    [
      "loading",
      () => new Promise<Response>(() => {}),
      "Getting the forecast and nearby places…",
    ],
    [
      "loaded",
      () => jsonResponse(200, forecast()),
      "Forecast updated at 14:05",
    ],
    [
      "failed",
      () => jsonResponse(503, { status: 503, service: "forecast" }),
      "Error: The weather service is unavailable. No forecast is shown.",
    ],
  ] as const)(
    "announces the %s message in the one status region of step 3 without moving focus",
    async (_case, answer, message) => {
      renderPlaces(answer)

      const region = await screen.findByRole("status", {
        name: "Places and forecast",
      })
      await vi.waitFor(() => expect(region).toHaveTextContent(message))
      expect(region).not.toHaveFocus()
      expect(region).not.toContainElement(document.activeElement as HTMLElement)
    },
  )

  it("gives each hours table a caption and column headers, and every verdict symbols with words", async () => {
    renderPlaces()
    const user = userEvent.setup()
    await screen.findByText("Forecast updated at 14:05")
    await user.click(
      screen.getByRole("button", { name: "Show forecast details, Kayaking" }),
    )

    await user.click(
      screen.getByRole("button", {
        name: "Show hours for Saturday 7 November 2026, Kayaking",
      }),
    )

    const table = screen.getByRole("table", {
      name: "Hours for Kayaking on Saturday 7 November 2026",
    })
    expect(within(table).getAllByRole("columnheader")).toHaveLength(6)
    for (const row of within(table).getAllByRole("row").slice(1)) {
      expect(row.textContent).toMatch(/★ Suitable|✗ Unsuitable/)
    }
    const noon = within(table)
      .getAllByRole("row")
      .find((row) => row.textContent?.includes("12:00–"))!
    expect(noon).toHaveTextContent("✗ Unsuitable")
    expect(noon).toHaveTextContent("Too windy: 9.0 m/s, maximum 8.0 m/s")
  })

  it("shows the suitable periods and the empty date with symbols and words", async () => {
    renderPlaces()
    const user = userEvent.setup()
    await screen.findByText("Forecast updated at 14:05")
    await user.click(
      screen.getByRole("button", { name: "Show forecast details, Kayaking" }),
    )

    expect(screen.getByText("★ Suitable 08:00–16:00 (8 h)")).toBeInTheDocument()
  })
})

describe("'checked again' notices accessibility", () => {
  it.each([
    [
      "/plan/setup",
      "Your plan setup needs to be checked again. Select Continue.",
    ],
    [
      "/plan/activities",
      "Your activities need to be checked again. Select Continue.",
    ],
  ])("shows the notice on %s in a status region", async (page, notice) => {
    usePlanSetupStore.getState().setChecked({
      location: kaunasPlace,
      dates: ["2026-11-07"],
      maxTravelDistanceKm: 30,
    })
    if (page === "/plan/setup") {
      usePlanSetupStore.getState().markOutdated()
    } else {
      usePlanActivitiesStore.getState().add(kayakingCategory)
      usePlanActivitiesStore.getState().markOutdated()
    }
    stubPlanSetup()
    renderApp(page)

    expect(await screen.findByText(notice)).toHaveAttribute("role", "status")
  })
})

describe("Places and forecast accessibility: the overview and places", () => {
  async function renderStep(places?: Parameters<typeof placesStepRoutes>[0]) {
    acceptKayakingAndMuseum()
    routeFetch(placesStepRoutes(places))
    renderApp("/plan/places")
    await screen.findByRole("table", { name: "Plan overview" })
  }

  function status() {
    return screen.getByRole("status", { name: "Places and forecast" })
  }

  it("has one h1, an overview table with a caption, column and row headers, and a Places h3 per activity region", async () => {
    await renderStep()

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    const table = screen.getByRole("table", { name: "Plan overview" })
    expect(table.querySelector("caption")).toHaveTextContent("Plan overview")
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((header) => header.textContent),
    ).toEqual(["Activity", "Place", "Sat 7 Nov · Sunrise 07:46 · Sunset 16:15"])
    expect(
      within(table)
        .getAllByRole("rowheader")
        .map((header) => header.textContent),
    ).toEqual(["Kayaking", "Museum"])
    // Kayaking's places are behind the "Places (2)" toggle inside its heading; Museum has none, so its
    // heading is plain (feature 018 FR-006, FR-008).
    const kayakingHeading = within(
      screen.getByRole("region", { name: "Kayaking" }),
    ).getByRole("heading", { level: 3, name: /^Places \(2\)/ })
    expect(
      within(kayakingHeading).getByRole("button", {
        name: "Places (2), Kayaking",
      }),
    ).toHaveAttribute("aria-expanded", "false")
    expect(
      within(screen.getByRole("region", { name: "Museum" })).getByRole(
        "heading",
        { level: 3, name: "Places" },
      ),
    ).toBeInTheDocument()
  })

  it("names each map link after its place, starting with its visible text and saying it opens a new tab", async () => {
    await renderStep()
    await openPlaces("Kayaking")

    const links = within(
      screen.getByRole("region", { name: "Kayaking" }),
    ).getAllByRole("link")
    expect(links.map((link) => link.getAttribute("aria-label"))).toEqual([
      "View on map, Nemuno slipway (opens in a new tab)",
      "View on map, Lampėdžių valčių nuleidimo vieta (opens in a new tab)",
    ])
    for (const link of links) {
      expect(link.getAttribute("aria-label")).toMatch(
        new RegExp(`^${link.textContent}`),
      )
    }
  })

  it("names Remove, Change activity and Show forecast details after their activity", async () => {
    const user = userEvent.setup()
    await renderStep()

    expect(
      screen.getByRole("button", { name: "Remove, Museum" }),
    ).toHaveTextContent("Remove")
    expect(
      screen.getByRole("button", { name: "Change activity, Museum" }),
    ).toHaveTextContent("Change activity")
    const details = screen.getByRole("button", {
      name: "Show forecast details, Kayaking",
    })
    expect(details).toHaveAttribute("aria-expanded", "false")

    await user.click(details)

    expect(
      screen.getByRole("button", { name: "Hide forecast details, Kayaking" }),
    ).toHaveAttribute("aria-expanded", "true")
  })

  it("announces the places updated time, a places error and the Retry in the one status region without moving focus into it", async () => {
    const user = userEvent.setup()
    let failing = true
    let release: (response: Response) => void = () => {}
    await renderStep(() =>
      failing
        ? jsonResponse(503, { status: 503, service: "places" })
        : new Promise<Response>((resolve) => {
            release = resolve
          }),
    )
    await vi.waitFor(() =>
      expect(status()).toHaveTextContent(
        "Error: The map data service is unavailable. No places are shown.",
      ),
    )
    expect(status()).not.toContainElement(document.activeElement as HTMLElement)

    failing = false
    await user.click(within(status()).getByRole("button", { name: "Retry" }))

    expect(status()).toHaveTextContent("Getting nearby places…")
    expect(status()).not.toContainElement(document.activeElement as HTMLElement)
    release(
      jsonResponse(
        200,
        planPlaces(
          ["category-kayaking", "category-museum"],
          {},
          {
            "category-museum": [],
          },
        ),
      ),
    )
    await vi.waitFor(() =>
      expect(status()).toHaveTextContent("Places updated at 14:05"),
    )
    expect(status()).not.toContainElement(document.activeElement as HTMLElement)
  })

  it("announces a removed activity in a status region", async () => {
    const user = userEvent.setup()
    await renderStep()

    await user.click(screen.getByRole("button", { name: "Remove, Museum" }))

    const removed = screen.getByText("Museum removed.")
    expect(removed).toHaveAttribute("role", "status")
    expect(removed).not.toContainElement(document.activeElement as HTMLElement)
  })

  it("tells suitability and the no-place flag with symbols and words, never colour alone", async () => {
    await renderStep()

    expect(
      screen.getByText("✗ No place found within 30 km."),
    ).toBeInTheDocument()
    const cells = within(screen.getByRole("table", { name: "Plan overview" }))
      .getAllByRole("cell")
      .map((cell) => cell.textContent ?? "")
    expect(cells).toContain("Place: ✗ No place found")
    for (const cell of cells.filter((text) => text.startsWith("Sat 7 Nov"))) {
      expect(cell).toMatch(
        /^Sat 7 Nov: (★ \d{2}:\d{2}–\d{2}:\d{2} \(\d+ h\)|✗ None)/,
      )
    }
  })
})

describe("Schedule Overview accessibility", () => {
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
        id: "act-k",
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
      {
        id: "act-m",
        categoryId: "cat-m",
        name: "Museum",
        type: "Indoor",
        durationHours: 2,
        requiresDaylight: false,
        maxWindMs: null,
        maxRainMmPerHour: null,
        minTemperatureC: null,
        maxTemperatureC: null,
      },
    ])
  }

  it("has exactly one h1 and the tab title 'Schedule overview - Spėk laiku'", async () => {
    acceptPlan()
    document.title = ""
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
    renderApp("/plan/schedule")

    expect(await screen.findAllByRole("heading", { level: 1 })).toHaveLength(1)
    await vi.waitFor(() =>
      expect(document.title).toBe("Schedule overview - Spėk laiku"),
    )
  })

  it("announces each scheduled row with time, activity name, place and weather using words", async () => {
    acceptPlan()
    routeFetch({
      "GET /api/auth/me": () => jsonResponse(401),
      "POST /api/plan-schedule": () =>
        jsonResponse(200, {
          generatedScheduleId: "6f1c2a8e-3b7d-4e55-9a10-0c4f2d9b7e31",
          scheduled: [
            {
              activityName: "Kayaking",
              date: "2026-11-15",
              startTime: "10:00",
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
              travel: null,
            },
            {
              activityName: "Museum",
              date: "2026-11-15",
              startTime: "14:00",
              endTime: "16:00",
              place: {
                name: "City Museum",
                latitude: 54.9,
                longitude: 23.9,
                distanceKm: 1.1,
                area: "Kaunas",
              },
              weather: {
                temperatureC: null,
                rainMmPerHour: null,
                windMs: null,
                isIndoor: true,
              },
              travel: null,
            },
          ],
          unscheduled: [],
          travel: { maxDistanceKm: 30, tripsOverLimit: 0 },
        }),
    })
    renderApp("/plan/schedule")
    await screen.findByRole("heading", { level: 1, name: "Schedule overview" })

    const kayakingItem = screen.getByText("Kayaking").closest("li")!
    expect(kayakingItem).toHaveTextContent("10:00–12:00")
    expect(kayakingItem).toHaveTextContent("Slipway")
    // Weather uses words (m/s, mm/h, °C), not colour alone.
    expect(kayakingItem.textContent).toMatch(/\d+(\.\d+)? m\/s wind/)

    const museumItem = screen.getByText("Museum").closest("li")!
    // Indoor activities state weather is irrelevant using words, not colour alone.
    expect(museumItem).toHaveTextContent(
      "Weather does not affect this indoor activity.",
    )
  })

  it("announces the travel after the place and weather, and the over-limit flag and summary in words", async () => {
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
    renderApp("/plan/schedule")
    const main = within(await screen.findByRole("main"))
    await main.findByRole("heading", { level: 1, name: "Schedule overview" })

    // Each entry reads place, weather, then the labelled travel (spec US4 scenarios 2 and 3).
    const picnic = main.getByText("Picnic").closest("li")!.textContent!
    expect(picnic.indexOf("Slipway")).toBeLessThan(picnic.indexOf("m/s wind"))
    expect(picnic.indexOf("m/s wind")).toBeLessThan(picnic.indexOf("Travel:"))
    expect(main.getByText("Kayaking").closest("li")).toHaveTextContent(
      "Travel: Start of the day",
    )
    // The flag is ✗ with words, never colour alone (spec FR-012).
    expect(picnic).toMatch(/Travel: ✗ 42\.0 km from Slipway, more than your/)

    // The summary is announced with the scheduling summary in the page's one status region; the
    // layout keeps its own status region for success banners outside <main>.
    const statuses = main.getAllByRole("status")
    expect(statuses).toHaveLength(1)
    expect(statuses[0]).toHaveTextContent(
      "✗ 1 trip longer than your 30 km limit.",
    )
  })

  it("names the unscheduled section with a heading and states reasons with words", async () => {
    acceptPlan()
    routeFetch({
      "GET /api/auth/me": () => jsonResponse(401),
      "POST /api/plan-schedule": () =>
        jsonResponse(200, {
          generatedScheduleId: null,
          scheduled: [],
          unscheduled: [
            { activityName: "Kayaking", reason: "noSuitableTime" },
            { activityName: "Museum", reason: "noPlace" },
          ],
          travel: { maxDistanceKm: 30, tripsOverLimit: 0 },
        }),
    })
    renderApp("/plan/schedule")
    await screen.findByRole("heading", { level: 1, name: "Schedule overview" })

    expect(
      screen.getByRole("heading", { name: "Could not be scheduled" }),
    ).toBeInTheDocument()
    // Unscheduled reasons use words, not colour alone.
    expect(screen.getByText(/Kayaking/).closest("li")).toHaveTextContent(
      "No suitable time found",
    )
    expect(screen.getByText(/Museum/).closest("li")).toHaveTextContent(
      "No place found",
    )
  })
})

// Feature 010 spec User Story 7, FR-018: saving a plan, My plans, the Home block and the plan page.
describe("Saved plans accessibility", () => {
  it("labels the plan name and ties its error to the field", async () => {
    acceptMuseumPlan()
    routeFetch(savedPlanRoutes())
    const user = userEvent.setup()
    renderApp("/plan/schedule")

    await user.click(await screen.findByRole("button", { name: "Save plan" }))
    const field = screen.getByLabelText("Plan name")
    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(field).toHaveAttribute("aria-invalid", "true")
    expect(field).toHaveAccessibleDescription("Error: Enter a plan name.")
    expect(field).toHaveFocus()
  })

  it("announces saving and success as status, and a failed save as an alert", async () => {
    acceptMuseumPlan()
    let answer: (response: Response) => void = () => {}
    routeFetch({
      ...savedPlanRoutes(),
      "POST /api/plans": () =>
        new Promise<Response>((resolve) => {
          answer = resolve
        }),
    })
    const user = userEvent.setup()
    renderApp("/plan/schedule")

    await user.click(await screen.findByRole("button", { name: "Save plan" }))
    await user.type(screen.getByLabelText("Plan name"), "Weekend")
    await user.click(screen.getByRole("button", { name: "Save" }))
    expect(await screen.findByText("Saving your plan…")).toHaveAttribute(
      "role",
      "status",
    )

    answer(jsonResponse(500))
    expect(
      (await screen.findByText(/Error: Plan could not be saved/)).closest(
        '[role="alert"]',
      ),
    ).not.toBeNull()
  })

  it("gives My plans one heading, a named table and Open links named after each plan", async () => {
    routeFetch(savedPlanRoutes(savedPlanSummaries(2)))
    renderApp("/plans")

    const table = await screen.findByRole("table", { name: "Your saved plans" })
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    expect(document.title).toBe("My plans - Spėk laiku")
    expect(
      within(table)
        .getAllByRole("link")
        .map((link) => link.getAttribute("aria-label")),
    ).toEqual(["Open Plan 1", "Open Plan 2"])
  })

  it("gives the plan page one heading, its name as the title and a breadcrumb trail", async () => {
    routeFetch(savedPlanRoutes())
    renderApp(`/plans/${savedPlanId}`)

    expect(
      await screen.findByRole("heading", { level: 1, name: longPlanName }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    expect(document.title).toBe(`${longPlanName} - Spėk laiku`)
    const breadcrumbs = screen.getByRole("navigation", { name: "Breadcrumb" })
    expect(within(breadcrumbs).getAllByRole("listitem")).toHaveLength(3)
  })

  it("announces the Home block's loading and error states", async () => {
    let answer: (response: Response) => void = () => {}
    routeFetch({
      ...savedPlanRoutes(),
      "GET /api/plans": () =>
        new Promise<Response>((resolve) => {
          answer = resolve
        }),
    })
    renderApp("/")

    expect(
      await screen.findByText("Loading your saved plans…"),
    ).toHaveAttribute("role", "status")
    answer(jsonResponse(500))
    expect(
      (
        await screen.findByText(/Error: Saved plans could not be loaded/)
      ).closest('[role="alert"]'),
    ).not.toBeNull()
  })
})

// Feature 011 User Story 6, FR-019, FR-020: plan management on My plans, the plan page and the planning steps.
describe("Plan management accessibility", () => {
  it("names every row action after its plan and makes the delete confirmation a named modal dialog", async () => {
    routeFetch(savedPlanRoutes(savedPlanSummaries(2)))
    const user = userEvent.setup()
    renderApp("/plans")
    const table = await screen.findByRole("table", { name: "Your saved plans" })

    expect(
      within(table)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual([
      "Duplicate Plan 1",
      "Delete Plan 1",
      "Duplicate Plan 2",
      "Delete Plan 2",
    ])

    await user.click(screen.getByRole("button", { name: "Delete Plan 1" }))

    const dialog = screen.getByRole("dialog", {
      name: "Delete 'Plan 1'? This cannot be undone.",
    })
    expect(dialog).toHaveAttribute("aria-modal", "true")
    expect(within(dialog).getByRole("button", { name: "Delete" })).toHaveFocus()
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
  })

  it("keeps a status region for the action messages before anything happens", async () => {
    routeFetch(savedPlanRoutes(savedPlanSummaries(1)))
    renderApp("/plans")

    await screen.findByRole("table", { name: "Your saved plans" })

    expect(screen.getAllByRole("status")).not.toHaveLength(0)
  })

  it("labels the Rename form and ties its error to the field", async () => {
    routeFetch(savedPlanRoutes())
    const user = userEvent.setup()
    renderApp(`/plans/${savedPlanId}`)
    await user.click(await screen.findByRole("button", { name: "Rename" }))
    const field = screen.getByLabelText("Plan name")
    await user.clear(field)

    await user.click(screen.getByRole("button", { name: "Save" }))

    expect(
      screen.getByRole("form", { name: "Rename plan" }),
    ).toBeInTheDocument()
    expect(field).toHaveAttribute("aria-invalid", "true")
    expect(field).toHaveAccessibleDescription("Error: Enter a plan name.")
    expect(field).toHaveFocus()
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
  })

  it("names the plan page's actions by what they do", async () => {
    routeFetch(savedPlanRoutes())
    renderApp(`/plans/${savedPlanId}`)

    await screen.findByRole("heading", { level: 1, name: longPlanName })

    for (const name of [
      "Edit plan",
      "Rename",
      `Duplicate ${longPlanName}`,
      `Delete ${longPlanName}`,
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument()
    }
  })

  it("shows the editing notice in words with a named Cancel editing button", async () => {
    acceptMuseumPlan()
    usePlanEditStore.getState().start({
      planId: savedPlanId,
      planName: "Weekend in Kaunas",
      ownerEmail: "user@example.com",
    })
    routeFetch({
      ...savedPlanRoutes(),
      "GET /api/plan-setup/period": () =>
        jsonResponse(200, {
          firstDate: "2026-11-14",
          lastDate: "2026-11-20",
          maxDates: 7,
        }),
    })
    renderApp("/plan/setup")

    expect(
      await screen.findByText(
        "Editing 'Weekend in Kaunas'. Your saved plan is not changed until you save.",
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Cancel editing" }),
    ).toBeInTheDocument()
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
  })
})

// Feature 012 User Story 7: the plan check for screen readers.
describe("Plan check accessibility", () => {
  it("labels the region, names each problem link by its activity and reason, and marks the entry in words", async () => {
    routeFetch(twoProblemRoutes())
    renderApp(`/plans/${savedPlanId}`)

    const region = await screen.findByRole("region", { name: "Plan check" })
    expect(
      within(region).getByRole("heading", { level: 2, name: "Plan check" }),
    ).toBeInTheDocument()
    const links = await within(region).findAllByRole("link")
    expect(links.map((link) => link.textContent)).toEqual(twoProblemLinkNames)
    for (const [index, link] of links.entries()) {
      expect(link).toHaveAccessibleName(twoProblemLinkNames[index])
    }
    expect(document.getElementById("scheduled-entry-0")).toHaveTextContent(
      "✗ Problem",
    )
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
  })
})

// The User accounts page (feature 014 spec FR-003, FR-014, FR-018, FR-019).
describe("User accounts accessibility", () => {
  function stubAccounts(search: () => Response = () => jsonResponse(200, {})) {
    return routeFetch({
      "GET /api/auth/me": () =>
        jsonResponse(200, signedInUser("Administrator")),
      "GET /api/admin/accounts": () =>
        jsonResponse(200, accountList([activeUser, suspendedUser])),
      [`GET /api/admin/accounts?search=${"a".repeat(257)}`]: search,
    })
  }

  it("has one h1, the tab title and the status and search regions", async () => {
    stubAccounts()
    document.title = ""
    renderApp("/admin/users")

    await screen.findByRole("table", { name: "User accounts" })

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    expect(document.title).toBe("User accounts - Spėk laiku")
    expect(
      within(screen.getByRole("main")).getByRole("status"),
    ).toBeInTheDocument()
    expect(screen.getByRole("search")).toBeInTheDocument()
    expect(screen.getByLabelText("Search by email")).toHaveAttribute(
      "type",
      "search",
    )
  })

  it("names every account button after its account", async () => {
    stubAccounts()
    renderApp("/admin/users")

    const table = await screen.findByRole("table", { name: "User accounts" })

    expect(
      within(table)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Suspend ana@example.com", "Reactivate bob@example.com"])
  })

  it("makes the suspend confirmation a named modal dialog with focus inside", async () => {
    stubAccounts()
    const user = userEvent.setup()
    renderApp("/admin/users")
    await user.click(
      await screen.findByRole("button", { name: "Suspend ana@example.com" }),
    )

    const dialog = screen.getByRole("dialog", {
      name: "Suspend ana@example.com? They will lose access until reactivated.",
    })
    expect(dialog).toHaveAttribute("aria-modal", "true")
    expect(
      within(dialog).getByRole("button", { name: "Suspend" }),
    ).toHaveFocus()
  })

  it("ties a search error to the field as text, not colour alone", async () => {
    stubAccounts(() =>
      jsonResponse(400, {
        errors: { search: ["Search text can be at most 256 characters."] },
      }),
    )
    const user = userEvent.setup()
    renderApp("/admin/users")
    await screen.findByRole("table", { name: "User accounts" })
    const field = screen.getByLabelText("Search by email")

    await user.click(field)
    await user.paste("a".repeat(257))
    await user.keyboard("{Enter}")

    await screen.findByText("Error: Search text can be at most 256 characters.")
    expect(field).toHaveAttribute("aria-invalid", "true")
    expect(descriptionsOf(field)).toEqual([
      "Error: Search text can be at most 256 characters.",
    ])
  })
})

// The Account page and its dialog (feature 016 spec FR-012, FR-013, User Story 3).
describe("Account page accessibility", () => {
  const question =
    "Delete your account user@example.com? All your saved plans will be deleted. This cannot be undone."

  function stubAccount(answer: () => Response | Promise<Response>) {
    let deleted = false
    return routeFetch({
      "GET /api/auth/me": () =>
        deleted ? jsonResponse(401) : jsonResponse(200, signedInUser()),
      "GET /api/plans": () => jsonResponse(200, []),
      "POST /api/account/delete": async () => {
        const response = await answer()
        deleted = response.status === 204
        return response
      },
    })
  }

  async function openDialog() {
    const user = userEvent.setup()
    await user.click(
      await screen.findByRole("button", { name: "Delete account" }),
    )
    return { user, dialog: screen.getByRole("dialog", { name: question }) }
  }

  it("has one h1, the tab title and the skip link first", async () => {
    stubAccount(() => jsonResponse(204))
    document.title = ""
    const user = userEvent.setup()
    renderApp("/account")
    await screen.findByRole("heading", { level: 1, name: "Account" })

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    expect(document.title).toBe("Account - Spėk laiku")
    expect(
      screen.getByRole("heading", { level: 2, name: "Delete account" }),
    ).toBeInTheDocument()
    await user.tab()
    expect(
      screen.getByRole("link", { name: "Skip to main content" }),
    ).toHaveFocus()
  })

  it("names the dialog after its question and labels the field", async () => {
    stubAccount(() => jsonResponse(204))
    renderApp("/account")

    const { dialog } = await openDialog()

    expect(dialog).toHaveAttribute("aria-modal", "true")
    expect(within(dialog).getByLabelText("Password")).toHaveAttribute(
      "id",
      "delete-account-password",
    )
  })

  it("links the field error to the field", async () => {
    stubAccount(() =>
      jsonResponse(400, { errors: { password: ["Password is incorrect."] } }),
    )
    renderApp("/account")
    const { user, dialog } = await openDialog()
    await user.type(within(dialog).getByLabelText("Password"), "wrong")

    await user.click(
      within(dialog).getByRole("button", { name: "Delete account" }),
    )

    const error = await within(dialog).findByText(
      "Error: Password is incorrect.",
    )
    const field = within(dialog).getByLabelText("Password")
    expect(field).toHaveAttribute("aria-invalid", "true")
    expect(field.getAttribute("aria-describedby")?.split(" ")).toContain(
      error.id,
    )
  })

  it("announces the pending text in a status region and errors in an alert region", async () => {
    let answer: (response: Response) => void = () => {}
    stubAccount(() => new Promise<Response>((resolve) => (answer = resolve)))
    renderApp("/account")
    const { user, dialog } = await openDialog()
    await user.type(within(dialog).getByLabelText("Password"), "Password123!")

    await user.click(
      within(dialog).getByRole("button", { name: "Delete account" }),
    )

    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "Deleting your account…",
    )
    answer(jsonResponse(500, {}))
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Error: Account could not be deleted. Try again.",
    )
  })

  it("announces the success message in the layout's status region after deletion", async () => {
    stubAccount(() => jsonResponse(204))
    renderApp("/account")
    const { user, dialog } = await openDialog()
    await user.type(within(dialog).getByLabelText("Password"), "Password123!")

    await user.click(
      within(dialog).getByRole("button", { name: "Delete account" }),
    )

    const message = await screen.findByText(
      "✓ Success: Your account has been deleted.",
    )
    expect(message.closest("[role='status']")).not.toBeNull()
    expect(screen.getByRole("main")).not.toContainElement(message)
  })
})

// The Service status page (feature 015 spec FR-002, FR-016, User Story 5).
describe("Service status accessibility", () => {
  it("has one h1 and labels each section by its h2", async () => {
    routeFetch(serviceStatusRoutes())
    renderApp("/admin/status")

    await screen.findByRole("table", { name: "External services" })

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1)
    for (const name of ["Services", "Recent errors"]) {
      const region = screen.getByRole("region", { name })
      const heading = within(region).getByRole("heading", { level: 2, name })
      expect(region).toHaveAttribute("aria-labelledby", heading.id)
    }
  })

  it("captions both tables and gives each row a row header", async () => {
    routeFetch(serviceStatusRoutes())
    renderApp("/admin/status")

    const services = await screen.findByRole("table", {
      name: "External services",
    })
    const errors = await screen.findByRole("table", {
      name: "Recent service errors",
    })

    for (const table of [services, errors]) {
      expect(table.querySelector("caption")).not.toBeNull()
      const rows = within(table).getAllByRole("row").slice(1)
      expect(rows.length).toBeGreaterThan(0)
      for (const row of rows) {
        expect(within(row).getAllByRole("rowheader")).toHaveLength(1)
      }
      expect(within(table).getAllByRole("columnheader").length).toBe(4)
    }
  })

  it("tells every status with ✓ or ✗ and a word, never by colour alone", async () => {
    routeFetch(serviceStatusRoutes())
    renderApp("/admin/status")

    const table = await screen.findByRole("table", {
      name: "External services",
    })

    expect(
      within(table)
        .getAllByRole("row")
        .slice(1)
        .map((row) => row.querySelectorAll("td")[0]?.textContent),
    ).toEqual([
      "Status: ✓ Available",
      "Status: ✓ Available",
      "Status: ✗ Unavailable",
    ])
  })

  it("announces the check and the loading in status regions without moving focus", async () => {
    routeFetch(
      serviceStatusRoutes({
        [statusRoute]: () => new Promise<Response>(() => {}),
        [errorsRoute]: () => new Promise<Response>(() => {}),
      }),
    )
    renderApp("/admin/status")

    const services = await screen.findByRole("region", { name: "Services" })
    const recent = screen.getByRole("region", { name: "Recent errors" })
    const checking = within(services).getByRole("status")
    const loading = within(recent).getByRole("status")

    expect(checking).toHaveTextContent("Checking services…")
    expect(loading).toHaveTextContent("Loading recent errors…")
    expect(services).not.toContainElement(document.activeElement as HTMLElement)
    expect(recent).not.toContainElement(document.activeElement as HTMLElement)
  })
})

// Alternatives on the plan page (feature 013 spec FR-019, User Story 5).
describe("Alternatives accessibility", () => {
  it("groups the alternatives by activity, captions the table and gives each row a row header", async () => {
    routeFetch(alternativesRoutes([morning, sunday]))
    renderApp(`/plans/${alternativesPlan.id}`)

    const group = await screen.findByRole("group", {
      name: "Alternatives for Cycling",
    })
    const table = within(group).getByRole("table", {
      name: "Alternatives for Cycling",
    })

    expect(table.querySelector("caption")).not.toBeNull()
    expect(within(table).getAllByRole("columnheader")).toHaveLength(3)
    const rows = within(table).getAllByRole("row").slice(1)
    expect(rows).toHaveLength(2)
    for (const row of rows) {
      expect(within(row).getAllByRole("rowheader")).toHaveLength(1)
    }
  })

  it("names every button by its activity and, for an alternative, its date and time", async () => {
    routeFetch(alternativesRoutes([morning, sunday]))
    renderApp(`/plans/${alternativesPlan.id}`)

    const group = await screen.findByRole("group", {
      name: "Alternatives for Cycling",
    })

    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual([
      "Accept Cycling, Sat 21 Nov 07:00–09:30",
      "Reject Cycling, Sat 21 Nov 07:00–09:30",
      "Accept Cycling, Sun 22 Nov 10:00–12:30",
      "Reject Cycling, Sun 22 Nov 10:00–12:30",
    ])
  })

  it("names Keep and Remove from schedule by their activity", async () => {
    routeFetch(alternativesRoutes([]))
    renderApp(`/plans/${alternativesPlan.id}`)

    const group = await screen.findByRole("group", {
      name: "Alternatives for Cycling",
    })

    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Keep Cycling", "Remove Cycling from schedule"])
  })

  it("announces the change without moving focus, then moves focus to the moved entry", async () => {
    let release: (response: Response) => void = () => {}
    routeFetch(
      alternativesRoutes(
        [morning],
        () => new Promise<Response>((resolve) => (release = resolve)),
      ),
    )
    const user = userEvent.setup()
    renderApp(`/plans/${alternativesPlan.id}`)
    const accept = await screen.findByRole("button", {
      name: "Accept Cycling, Sat 21 Nov 07:00–09:30",
    })

    await user.click(accept)

    const region = screen.getByRole("region", { name: "Plan check" })
    const status = within(region).getByRole("status")
    expect(status).toHaveTextContent("Applying changes…")
    expect(accept).toHaveFocus()
    release(jsonResponse(200, movedPlan))

    await waitFor(() =>
      expect(within(region).getByRole("status")).toHaveTextContent(
        "✓ Success: Changes applied.",
      ),
    )
    await waitFor(() =>
      expect(document.getElementById("scheduled-entry-0")).toHaveFocus(),
    )
    expect(region).not.toContainElement(document.activeElement as HTMLElement)
  })
})
