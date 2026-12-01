using Microsoft.Extensions.Options;
using SpekLaiku.Api.Clients;

namespace SpekLaiku.Api.Services;

/// <summary>
/// Searches the map data for places, trying the main server and then the fallback server when one is configured
/// (feature 017 spec FR-007, FR-009 to FR-014; research sections 5 to 7). The first answer is used, even one
/// without places (FR-010). Only a map data service failure moves on to the next server (FR-009); a cancelled
/// request or any other exception passes through at once. Each server is asked at most once per request (FR-014).
/// Each attempt gets the server's waiting time or what is left of the request's deadline, whichever is shorter;
/// with less than <see cref="RequestDeadline.ShortestAttempt"/> left, no further server is contacted (FR-007).
/// When every attempt fails, the last failure is thrown (FR-012); when no server could be contacted at all, the
/// failure is a timeout. Each failed attempt has already been logged by the client with its server role (FR-013), and is
/// recorded with that role for the Service status page, also when the fallback then answers (feature 015 spec FR-009).
/// Not contacting a server for lack of time is no server's failure, so it is only logged; nor is a timeout of an
/// attempt that was given less than the server's own waiting time, which is only logged by the client.
/// </summary>
public sealed class MapPlacesSearchService(
    IMapPlacesClient client,
    IOptions<MapDataOptions> options,
    ILogger<MapPlacesSearchService> logger,
    IServiceErrorRecorder errorRecorder)
{
    /// <summary>
    /// The places within <paramref name="radiusKm"/> of the position that have at least one of the
    /// <paramref name="tags"/>, from the first map data server that answers before <paramref name="deadline"/>.
    /// </summary>
    public async Task<IReadOnlyList<MapElement>> FindAsync(
        double latitude,
        double longitude,
        int radiusKm,
        IReadOnlyList<string> tags,
        RequestDeadline deadline,
        CancellationToken cancellationToken)
    {
        ExternalServiceException? lastFailure = null;
        foreach (var server in options.Value.Servers())
        {
            var remaining = deadline.Remaining;
            var time = server.Timeout < remaining ? server.Timeout : remaining;
            if (time < RequestDeadline.ShortestAttempt)
            {
                // Neither the address nor the request is logged (FR-013).
                logger.LogWarning(
                    "Map data service not contacted: no time left for the {Server} server",
                    server.Role.ToLogName());
                break;
            }

            try
            {
                return await client.FindAsync(server, time, latitude, longitude, radiusKm, tags, cancellationToken);
            }
            catch (ExternalServiceException failure) when (failure.Service == ExternalService.MapData)
            {
                if (!RanOutOfRequestTime(failure, time, server))
                {
                    await errorRecorder.RecordAsync(failure, server.Role);
                }

                lastFailure = failure;
            }
        }

        throw lastFailure ?? new ExternalServiceException(ExternalService.MapData, FailureKind.Timeout);
    }

    // A timeout within less than the server's own waiting time means the request's deadline ran out, not that the
    // server failed, so it is not recorded against the server (feature 015 code review).
    private static bool RanOutOfRequestTime(ExternalServiceException failure, TimeSpan time, MapDataServer server) =>
        failure.Kind == FailureKind.Timeout && time < server.Timeout;
}
