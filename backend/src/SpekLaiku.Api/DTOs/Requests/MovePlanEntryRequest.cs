namespace SpekLaiku.Api.DTOs.Requests;

/// <summary>
/// Move one scheduled entry to an alternative's date and start (feature 013 contracts/plan-alternatives-api.md). The
/// version is the one the check returned. The start is "HH:mm"; the service checks every field, so a missing one gets
/// its field message.
/// </summary>
public sealed record MovePlanEntryRequest(uint? Version, DateOnly? Date, string? StartTime);
