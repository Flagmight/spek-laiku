using SpekLaiku.Api.Clients;

namespace SpekLaiku.Api.Entities;

/// <summary>
/// One failure of an external service during a user's request (feature 015 spec FR-009). It belongs to no account and
/// holds no user data: no position, dates, plan, tags, search text, address or user id (spec FR-010). Kept 30 days and at
/// most 500 rows (spec FR-012).
/// </summary>
public class ServiceError
{
    public long Id { get; set; }
    public DateTime OccurredAtUtc { get; set; }
    public ExternalService Service { get; set; }

    /// <summary>The map data server for <see cref="ExternalService.MapData"/>; <c>null</c> for the other services.</summary>
    public MapDataServerRole? Server { get; set; }

    public FailureKind Kind { get; set; }

    /// <summary>The HTTP status the service answered, when there was one.</summary>
    public int? StatusCode { get; set; }
}
