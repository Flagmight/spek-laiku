using Microsoft.Extensions.Options;
using SpekLaiku.Api.Clients;

namespace SpekLaiku.Api.Services;

/// <summary>
/// Checks every external service at once with one small request each, through the same clients, addresses and time
/// limits as users' requests (feature 015 spec FR-003, FR-004; research section 5). The requests use a fixed point in
/// Vilnius and a fixed search text, never anything of a user. The clients are called directly, not through the services
/// that cache answers and record errors, so a check is never cached and never recorded (spec FR-007).
/// </summary>
public sealed class ServiceStatusService(
    IForecastClient forecastClient,
    IGeocodingClient geocodingClient,
    IMapPlacesClient mapPlacesClient,
    IOptions<MapDataOptions> mapDataOptions,
    ForecastPeriod forecastPeriod,
    TimeProvider clock)
{
    public const double CheckLatitude = 54.6872;
    public const double CheckLongitude = 25.2797;
    public const string CheckSearchText = "Vilnius";
    public const string CheckTag = "amenity=townhall";
    public const int CheckRadiusKm = 1;

    public async Task<ServiceStatusReport> CheckAsync(CancellationToken cancellationToken)
    {
        var (today, _) = forecastPeriod.GetCurrent();
        var checks = new List<Task<ServiceCheck>>
        {
            CheckOneAsync(
                CheckedService.Forecast,
                OpenMeteoForecastClient.Timeout,
                () => forecastClient.GetAsync(CheckLatitude, CheckLongitude, today, today, cancellationToken),
                cancellationToken),
            CheckOneAsync(
                CheckedService.LocationSearch,
                OpenMeteoGeocodingClient.Timeout,
                () => geocodingClient.SearchAsync(CheckSearchText, cancellationToken),
                cancellationToken)
        };
        foreach (var server in mapDataOptions.Value.Servers())
        {
            checks.Add(CheckOneAsync(
                server.Role == MapDataServerRole.Main ? CheckedService.MapDataMain : CheckedService.MapDataFallback,
                server.Timeout,
                () => mapPlacesClient.FindAsync(
                    server, server.Timeout, CheckLatitude, CheckLongitude, CheckRadiusKm, [CheckTag], cancellationToken),
                cancellationToken));
        }

        var results = await Task.WhenAll(checks);
        return new ServiceStatusReport(clock.GetUtcNow(), results);
    }

    // Any answer the client accepts is a correct answer, even an empty one. A service failure gives its kind and status;
    // the check's own deadline running out counts as that service not answering in time.
    private async Task<ServiceCheck> CheckOneAsync<T>(
        CheckedService service,
        TimeSpan timeLimit,
        Func<Task<T>> call,
        CancellationToken cancellationToken)
    {
        var start = clock.GetTimestamp();
        try
        {
            await call();
            return new ServiceCheck(service, true, clock.GetElapsedTime(start), timeLimit, null, null);
        }
        catch (ExternalServiceException failure)
        {
            return new ServiceCheck(service, false, null, timeLimit, failure.Kind, failure.StatusCode);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            return new ServiceCheck(service, false, null, timeLimit, FailureKind.Timeout, null);
        }
    }
}
