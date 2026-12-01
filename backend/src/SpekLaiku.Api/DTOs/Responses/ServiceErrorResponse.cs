namespace SpekLaiku.Api.DTOs.Responses;

/// <summary>
/// One recorded service error (feature 015 contracts/service-status-api.md): exactly these five values, never anything
/// from the user's request (spec FR-010).
/// </summary>
public sealed record ServiceErrorResponse(
    DateTime OccurredAt,
    string Service,
    string? Server,
    string Kind,
    int? StatusCode);
