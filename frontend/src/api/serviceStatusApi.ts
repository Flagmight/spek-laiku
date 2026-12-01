import type { ServiceErrorList, ServiceStatus } from "../types/serviceStatus"
import { ApiError, apiFetch } from "./apiClient"

// The live check of every external service (feature 015 contracts/service-status-api.md). Any status other than 200,
// including 401 and 403, throws ApiError with that status. Network and abort errors pass through.
export async function getServiceStatus(
  signal?: AbortSignal,
): Promise<ServiceStatus> {
  const response = await apiFetch("/api/admin/service-status", { signal })
  if (response.status === 200) {
    return (await response.json()) as ServiceStatus
  }

  throw new ApiError(response.status)
}

// The newest recorded service errors of the last 30 days, with how many there are. Errors as above.
export async function getServiceErrors(
  signal?: AbortSignal,
): Promise<ServiceErrorList> {
  const response = await apiFetch("/api/admin/service-errors", { signal })
  if (response.status === 200) {
    return (await response.json()) as ServiceErrorList
  }

  throw new ApiError(response.status)
}
