namespace SpekLaiku.Api.DTOs.Responses;

/// <summary>A live check of every external service, in the order of feature 015 spec FR-002.</summary>
public sealed record ServiceStatusResponse(DateTimeOffset CheckedAt, IReadOnlyList<ServiceCheckResponse> Services);
