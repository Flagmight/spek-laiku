import { describe, expect, it } from "vitest"
import {
  checkFailureText,
  checkedServiceName,
  errorFailureText,
  errorServiceName,
  responseTimeText,
  serverText,
} from "../helpers/serviceText"

describe("service names", () => {
  it.each([
    ["forecast", "Weather forecast (Open-Meteo)"],
    ["locationSearch", "Location search (Open-Meteo)"],
    ["mapDataMain", "Map data (main server)"],
    ["mapDataFallback", "Map data (fallback server)"],
  ] as const)("names the checked service %s", (service, name) => {
    expect(checkedServiceName(service)).toBe(name)
  })

  it.each([
    ["forecast", "Weather forecast (Open-Meteo)"],
    ["locationSearch", "Location search (Open-Meteo)"],
    ["mapData", "Map data"],
  ] as const)("names the error service %s", (service, name) => {
    expect(errorServiceName(service)).toBe(name)
  })

  it("names the map data servers", () => {
    expect(serverText("main")).toBe("Main")
    expect(serverText("fallback")).toBe("Fallback")
  })
})

describe("checkFailureText", () => {
  it("gives the service's own time limit for a timeout", () => {
    expect(checkFailureText({ kind: "timeout", statusCode: null }, 6)).toBe(
      "No answer within 6 seconds",
    )
  })

  it.each([
    ["network", null, "No connection"],
    ["unexpectedStatus", 502, "Unexpected answer: status 502"],
    ["invalidResponse", 200, "The answer could not be read"],
  ] as const)("says %s in words", (kind, statusCode, text) => {
    expect(checkFailureText({ kind, statusCode }, 4)).toBe(text)
  })
})

describe("errorFailureText", () => {
  it("says a past timeout without a time limit", () => {
    expect(errorFailureText("timeout", null)).toBe("No answer in time")
  })

  it.each([
    ["network", null, "No connection"],
    ["unexpectedStatus", 503, "Unexpected answer: status 503"],
    ["invalidResponse", 200, "The answer could not be read"],
  ] as const)("says %s in the same words as the check", (kind, code, text) => {
    expect(errorFailureText(kind, code)).toBe(text)
  })
})

describe("responseTimeText", () => {
  it.each([
    [412, "0.4 s"],
    [1830, "1.8 s"],
    [40, "0.0 s"],
    [6000, "6.0 s"],
  ])("shows %i ms as %s", (milliseconds, text) => {
    expect(responseTimeText(milliseconds)).toBe(text)
  })
})
