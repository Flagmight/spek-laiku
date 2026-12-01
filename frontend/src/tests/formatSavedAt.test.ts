import { describe, expect, it } from "vitest"
import {
  formatCheckedAt,
  formatErrorTime,
  formatPlanDates,
  formatRegistrationDate,
  formatSavedAt,
  formatSavedDate,
} from "../helpers/formatSavedAt"

describe("formatErrorTime and formatCheckedAt (feature 015)", () => {
  it("shows a service error's winter time in Lithuanian time", () => {
    expect(formatErrorTime("2026-11-30T12:05:00Z")).toBe(
      "Mon 30 Nov 2026 at 14:05",
    )
  })

  it("shows a service error's summer time in Lithuanian time", () => {
    expect(formatErrorTime("2026-07-04T21:30:00Z")).toBe(
      "Sun 5 Jul 2026 at 00:30",
    )
  })

  it("shows when the services were checked as the Lithuanian time alone", () => {
    expect(formatCheckedAt("2026-11-30T12:05:03Z")).toBe("14:05")
    expect(formatCheckedAt("2026-07-04T21:30:00Z")).toBe("00:30")
  })
})

describe("formatSavedAt", () => {
  it("shows a winter time in Lithuanian time (UTC+2)", () => {
    expect(formatSavedAt("2026-11-21T12:05:00Z")).toBe(
      "Saved on Sat 21 Nov 2026 at 14:05",
    )
  })

  it("shows a summer time in Lithuanian time (UTC+3)", () => {
    expect(formatSavedAt("2026-07-04T21:30:00Z")).toBe(
      "Saved on Sun 5 Jul 2026 at 00:30",
    )
  })

  it("shows the date alone for the plan page's note", () => {
    expect(formatSavedDate("2026-11-21T12:05:00Z")).toBe("Sat 21 Nov 2026")
  })
})

describe("formatRegistrationDate", () => {
  it("shows the registration date alone, in Lithuanian time", () => {
    expect(formatRegistrationDate("2026-11-21T12:05:00Z")).toBe(
      "Sat 21 Nov 2026",
    )
  })

  it("shows the next day for a late evening in UTC, which is after midnight in Vilnius", () => {
    expect(formatRegistrationDate("2026-11-21T23:30:00Z")).toBe(
      "Sun 22 Nov 2026",
    )
  })
})

describe("formatPlanDates", () => {
  it("joins the dates with commas, even when they do not follow each other", () => {
    expect(formatPlanDates(["2026-11-21", "2026-11-22", "2026-11-25"])).toBe(
      "Sat 21 Nov, Sun 22 Nov, Wed 25 Nov",
    )
  })

  it("shows one date", () => {
    expect(formatPlanDates(["2026-11-21"])).toBe("Sat 21 Nov")
  })
})
