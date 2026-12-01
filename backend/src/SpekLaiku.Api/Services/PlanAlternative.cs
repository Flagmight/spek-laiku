namespace SpekLaiku.Api.Services;

/// <summary>
/// One new time for a scheduled activity with problems: its date, its start on a whole planning hour, its end after
/// the activity's own duration, and the forecast weather at its start hour (feature 013 spec FR-002, FR-006;
/// data-model.md "PlanAlternative"). Computed for each check and never stored.
/// </summary>
public sealed record PlanAlternative(DateOnly Date, TimeOnly StartTime, TimeOnly EndTime, WeatherSnapshot Weather);
