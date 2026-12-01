namespace SpekLaiku.Api.DTOs.Responses;

/// <summary>
/// A saved plan checked against the latest forecast (feature 012 contracts/plan-check-api.md). <see cref="Status"/>
/// is <c>"checked"</c>, <c>"allPast"</c> or, for a plan without scheduled activities, <c>"empty"</c>;
/// <see cref="Entries"/> follow the order of the saved plan's schedule. <see cref="Version"/> is sent back with a move
/// or remove (feature 013 contracts/plan-alternatives-api.md).
/// </summary>
public sealed record PlanCheckResponse(
    DateTimeOffset SavedAt,
    uint Version,
    string Status,
    string? ForecastUpdatedAt,
    IReadOnlyList<PlanCheckEntryResponse> Entries);
