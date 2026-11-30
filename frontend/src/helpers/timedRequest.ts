// After this long without an answer a step 3 request counts as a server error (feature 006 FR-006,
// feature 007 FR-009). Shared by the forecast and places stores.
export const planRequestTimeoutMs = 10_000

// The Service status check may take up to 15 seconds before it counts as a server error (feature 015 spec FR-006).
export const serviceCheckTimeoutMs = 15_000

// Aborts the request after timeoutMs (planRequestTimeoutMs unless given). Call the returned function once the answer
// has arrived, so a later abort cannot hit a finished request.
export function startTimeout(
  controller: AbortController,
  timeoutMs: number = planRequestTimeoutMs,
): () => void {
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  return () => clearTimeout(timer)
}
