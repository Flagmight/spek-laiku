namespace SpekLaiku.Api.DTOs.Responses;

/// <summary>
/// One saved plan in a list, and the answer to a save, a copy or a rename (feature 010 contracts/plans-api.md). The
/// version is the one the plan check returns (feature 013), so the plan page keeps it current after a rename.
/// </summary>
public sealed record SavedPlanSummaryResponse(
    Guid Id,
    string Name,
    string LocationName,
    IReadOnlyList<DateOnly> Dates,
    DateTimeOffset SavedAt,
    uint Version);
