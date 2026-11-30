using SpekLaiku.Api.Clients;

namespace SpekLaiku.Api.Services;

/// <summary>
/// Records a failure of an external service during a user's request (feature 015 spec FR-009). The interface exists so
/// the services that call the external clients can be tested with a fake.
/// </summary>
public interface IServiceErrorRecorder
{
    /// <summary>
    /// Records <paramref name="failure"/>; <paramref name="server"/> is the map data server it came from, kept only for
    /// map data. Never throws: a failure to record must not change the user's request (spec FR-011).
    /// </summary>
    Task RecordAsync(ExternalServiceException failure, MapDataServerRole? server);
}
