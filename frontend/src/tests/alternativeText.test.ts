import { describe, expect, it } from "vitest"
import {
  acceptName,
  alternativeTimeText,
  keepName,
  rejectName,
  removeName,
} from "../helpers/alternativeText"
import type { PlanAlternative } from "../types/planCheck"

const alternative: PlanAlternative = {
  date: "2026-11-21",
  startTime: "14:00",
  endTime: "15:30",
  weather: { temperatureC: 7, rainMmPerHour: 0, windMs: 5, isIndoor: false },
}

// Feature 013 spec FR-006, FR-019.
describe("alternativeText", () => {
  it("words the date and time of an alternative", () => {
    expect(alternativeTimeText(alternative)).toBe("Sat 21 Nov, 14:00–15:30")
  })

  it("names Accept and Reject after the activity and the alternative's time", () => {
    expect(acceptName("Kayaking", alternative)).toBe(
      "Accept Kayaking, Sat 21 Nov 14:00–15:30",
    )
    expect(rejectName("Kayaking", alternative)).toBe(
      "Reject Kayaking, Sat 21 Nov 14:00–15:30",
    )
  })

  it("names Keep and Remove from schedule after the activity", () => {
    expect(keepName("Picnic")).toBe("Keep Picnic")
    expect(removeName("Picnic")).toBe("Remove Picnic from schedule")
  })
})
