namespace SpekLaiku.Api.Services;

/// <summary>
/// The result of checking one saved plan against the latest forecast (feature 012 data-model.md PlanCheck). It is
/// never stored. <see cref="Entries"/> has one entry per scheduled activity of the saved plan, in the stored order.
/// <see cref="AllPast"/> holds exactly when every entry is past, and then <see cref="ForecastUpdatedAt"/> is
/// <c>null</c> because no forecast was used. <see cref="Version"/> is the plan's version when it was read, which a
/// move or remove sends back; <see cref="Empty"/> holds when the plan has no scheduled activity, and then nothing is
/// checked and no forecast is used (feature 013 research sections 4 and 10).
/// </summary>
public sealed record PlanCheck(
    DateTime SavedAt,
    bool AllPast,
    TimeOnly? ForecastUpdatedAt,
    IReadOnlyList<PlanCheckEntry> Entries,
    uint Version,
    bool Empty = false);
