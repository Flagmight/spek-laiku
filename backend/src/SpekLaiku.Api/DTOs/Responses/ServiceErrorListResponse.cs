namespace SpekLaiku.Api.DTOs.Responses;

/// <summary>
/// The Recent errors list: the newest 50 errors of the last 30 days, newest first. <see cref="Total"/> counts every error
/// of those 30 days (feature 015 spec FR-008).
/// </summary>
public sealed record ServiceErrorListResponse(int Total, IReadOnlyList<ServiceErrorResponse> Errors);
