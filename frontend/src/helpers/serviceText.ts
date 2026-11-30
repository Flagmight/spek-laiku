import type {
  CheckedService,
  ErrorService,
  FailureKind,
  MapDataServer,
  ServiceFailure,
} from "../types/serviceStatus"

// The words the Service status page uses (feature 015 spec FR-002, FR-004, FR-008). Display only.

const checkedServiceNames: Record<CheckedService, string> = {
  forecast: "Weather forecast (Open-Meteo)",
  locationSearch: "Location search (Open-Meteo)",
  mapDataMain: "Map data (main server)",
  mapDataFallback: "Map data (fallback server)",
}

const errorServiceNames: Record<ErrorService, string> = {
  forecast: "Weather forecast (Open-Meteo)",
  locationSearch: "Location search (Open-Meteo)",
  mapData: "Map data",
}

export function checkedServiceName(service: CheckedService): string {
  return checkedServiceNames[service]
}

// An error row names the server in its own column, so map data is "Map data" here.
export function errorServiceName(service: ErrorService): string {
  return errorServiceNames[service]
}

export function serverText(server: MapDataServer): string {
  return server === "main" ? "Main" : "Fallback"
}

function failureText(kind: FailureKind, statusCode: number | null): string {
  switch (kind) {
    case "network":
      return "No connection"
    case "unexpectedStatus":
      return statusCode === null
        ? "Unexpected answer"
        : `Unexpected answer: status ${statusCode}`
    case "invalidResponse":
      return "The answer could not be read"
    case "timeout":
      return "No answer in time"
  }
}

// The reason a service is unavailable right now, with its own time limit for a timeout.
export function checkFailureText(
  failure: ServiceFailure,
  timeoutSeconds: number,
): string {
  return failure.kind === "timeout"
    ? `No answer within ${timeoutSeconds} seconds`
    : failureText(failure.kind, failure.statusCode)
}

// The reason of a recorded error. A past request's time limit is not kept, so a timeout is "No answer in time"
// (feature 015 spec FR-008).
export function errorFailureText(
  kind: FailureKind,
  statusCode: number | null,
): string {
  return failureText(kind, statusCode)
}

// 412 → "0.4 s", 1830 → "1.8 s".
export function responseTimeText(milliseconds: number): string {
  return `${(milliseconds / 1000).toFixed(1)} s`
}
