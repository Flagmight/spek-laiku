namespace SpekLaiku.Api.DTOs.Responses;

/// <summary>One new time for an activity with problems (feature 013 contracts/plan-alternatives-api.md).</summary>
public sealed record PlanAlternativeResponse(
    DateOnly Date,
    string StartTime,
    string EndTime,
    WeatherSnapshotResponse Weather);
