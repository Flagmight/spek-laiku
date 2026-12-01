using SpekLaiku.Api.Clients;

namespace SpekLaiku.Api.Services;

/// <summary>The services the Service status page checks, in the order it lists them (feature 015 spec FR-002).</summary>
public enum CheckedService
{
    Forecast,
    LocationSearch,
    MapDataMain,
    MapDataFallback
}

/// <summary>
/// One service at one moment: available with its <see cref="ResponseTime"/>, or not with the <see cref="Kind"/> of
/// failure and the <see cref="StatusCode"/> it answered. <see cref="TimeLimit"/> is the service's own time limit
/// (spec FR-004). Never stored (spec FR-007).
/// </summary>
public sealed record ServiceCheck(
    CheckedService Service,
    bool Available,
    TimeSpan? ResponseTime,
    TimeSpan TimeLimit,
    FailureKind? Kind,
    int? StatusCode);

/// <summary>The result of one live check of every service (feature 015 data-model.md).</summary>
public sealed record ServiceStatusReport(DateTimeOffset CheckedAt, IReadOnlyList<ServiceCheck> Services);
