namespace SpekLaiku.Api.DTOs.Responses;

/// <summary>
/// One scheduled activity of a checked plan (feature 012 contracts/plan-check-api.md), with its alternatives
/// (feature 013 contracts/plan-alternatives-api.md). Its position in the answer is its entry index.
/// </summary>
public sealed record PlanCheckEntryResponse(
    DateOnly Date,
    string StartTime,
    string EndTime,
    string ActivityName,
    bool Past,
    WeatherSnapshotResponse? Weather,
    IReadOnlyList<PlanProblemResponse> Problems,
    IReadOnlyList<PlanAlternativeResponse> Alternatives);
