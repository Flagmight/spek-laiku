namespace SpekLaiku.Api.DTOs.Responses;

/// <summary>Why a service is unavailable: the kind of failure and the status it answered, if any.</summary>
public sealed record ServiceFailureResponse(string Kind, int? StatusCode);

/// <summary>
/// One service as checked just now (feature 015 contracts/service-status-api.md). It names the service, never its
/// address (spec FR-002). <see cref="TimeoutSeconds"/> is the service's own time limit.
/// </summary>
public sealed record ServiceCheckResponse(
    string Service,
    bool Available,
    int? ResponseTimeMs,
    int TimeoutSeconds,
    ServiceFailureResponse? Failure);
