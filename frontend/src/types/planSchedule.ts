import type { PlanForecastRequest } from "./planForecast"
import type { NearbyPlace } from "./planPlaces"

// The schedule for a plan as POST /api/plan-schedule sends it (contracts/plan-schedule-api.md of
// features 008 and 009). Dates are "yyyy-MM-dd" and times "HH:mm" in Lithuanian time. Every rule
// behind these values is decided on the server, including which place each activity uses and
// whether a trip is over the plan's maximum travel distance; the page only shows and words them.

export interface WeatherSnapshot {
  temperatureC: number | null
  rainMmPerHour: number | null
  windMs: number | null
  isIndoor: boolean
}

// The trip from the previous scheduled activity on the same date. The distance is already
// rounded to 0.1 km; overLimit is true when it is greater than the plan's maximum.
export interface TravelLeg {
  fromPlaceName: string
  distanceKm: number
  overLimit: boolean
}

// The plan-level travel check: the maximum used and how many trips are over it.
export interface TravelSummary {
  maxDistanceKm: number
  tripsOverLimit: number
}

export interface ScheduledActivity {
  activityName: string
  date: string // "yyyy-MM-dd"
  startTime: string // "HH:mm"
  endTime: string // "HH:mm"
  place: NearbyPlace
  weather: WeatherSnapshot
  travel: TravelLeg | null // null for the first activity of its date
}

// Why an activity is not in the schedule; "removed" when its owner removed it from a saved plan (feature 013
// spec FR-013).
export type UnscheduledReason = "noPlace" | "noSuitableTime" | "removed"

export interface UnscheduledActivity {
  activityName: string
  reason: UnscheduledReason
}

export interface PlanSchedule {
  // The server remembers this schedule for 30 minutes so it can be saved (feature 010
  // contracts/plan-schedule-api.md); null when nothing was scheduled.
  generatedScheduleId: string | null
  scheduled: ScheduledActivity[]
  unscheduled: UnscheduledActivity[]
  travel: TravelSummary
}

// The same body as the forecast and places requests.
export type PlanScheduleRequest = PlanForecastRequest
