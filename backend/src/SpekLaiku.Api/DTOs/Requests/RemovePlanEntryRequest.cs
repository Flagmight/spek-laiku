namespace SpekLaiku.Api.DTOs.Requests;

/// <summary>
/// Remove one scheduled entry from the schedule (feature 013 contracts/plan-alternatives-api.md). The version is the
/// one the check returned.
/// </summary>
public sealed record RemovePlanEntryRequest(uint? Version);
