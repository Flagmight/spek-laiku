// The Service status answers (feature 015 contracts/service-status-api.md). Times are UTC instants.

export type CheckedService =
  "forecast" | "locationSearch" | "mapDataMain" | "mapDataFallback"

export type FailureKind =
  "timeout" | "network" | "unexpectedStatus" | "invalidResponse"

export interface ServiceFailure {
  kind: FailureKind
  statusCode: number | null
}

export interface ServiceCheck {
  service: CheckedService
  available: boolean
  responseTimeMs: number | null
  // The service's own time limit, for "No answer within N seconds".
  timeoutSeconds: number
  failure: ServiceFailure | null
}

export interface ServiceStatus {
  checkedAt: string
  services: ServiceCheck[]
}

export type ErrorService = "forecast" | "locationSearch" | "mapData"

export type MapDataServer = "main" | "fallback"

export interface ServiceErrorEntry {
  occurredAt: string
  service: ErrorService
  // Only for map data errors.
  server: MapDataServer | null
  kind: FailureKind
  statusCode: number | null
}

export interface ServiceErrorList {
  // Every error of the last 30 days; errors holds the newest 50.
  total: number
  errors: ServiceErrorEntry[]
}
