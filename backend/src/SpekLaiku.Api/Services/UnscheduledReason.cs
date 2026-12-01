namespace SpekLaiku.Api.Services;

/// <summary>
/// Why an activity is not in the schedule (spec FR-006, FR-036). <see cref="Removed"/> is set when the plan's owner
/// removes it from a saved plan (feature 013 spec FR-013). Stored by name in saved plans, so a new member is added
/// last and none is renamed.
/// </summary>
public enum UnscheduledReason
{
    NoPlace,
    NoSuitableTime,
    Removed,
}
