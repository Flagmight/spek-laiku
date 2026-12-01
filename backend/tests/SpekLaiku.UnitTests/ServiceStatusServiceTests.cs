using Microsoft.Extensions.Options;
using SpekLaiku.Api.Clients;
using SpekLaiku.Api.Services;

namespace SpekLaiku.UnitTests;

/// <summary>
/// The live check of every external service (feature 015 spec FR-002 to FR-004, FR-007; research section 5). The test
/// clock controls the measured times, so each response time is exact.
/// </summary>
public sealed class ServiceStatusServiceTests
{
    // 14:05 on 2026-11-30 in Vilnius (UTC+2).
    private readonly FixedTimeProvider clock = new(DateTimeOffset.Parse("2026-11-30T12:05:00Z"));
    private readonly RecordingForecastClient forecast = new();
    private readonly RecordingGeocodingClient geocoding = new();
    private readonly RecordingMapPlacesClient mapPlaces = new();

    private static readonly MapDataOptions MainOnly = new() { MainServer = "https://main.test/", MainTimeoutSeconds = 6 };

    private static readonly MapDataOptions WithFallback = new()
    {
        MainServer = "https://main.test/",
        MainTimeoutSeconds = 6,
        FallbackServer = "https://fallback.test/",
        FallbackTimeoutSeconds = 3
    };

    [Fact]
    public async Task AllAnswer_EachIsAvailableWithItsOwnResponseTime()
    {
        forecast.OnCall = () => clock.UtcNow += TimeSpan.FromMilliseconds(400);
        geocoding.OnCall = () => clock.UtcNow += TimeSpan.FromMilliseconds(200);
        mapPlaces.OnCall = _ => clock.UtcNow += TimeSpan.FromMilliseconds(1800);

        var report = await CheckAsync(MainOnly);

        Assert.Equal(
            [CheckedService.Forecast, CheckedService.LocationSearch, CheckedService.MapDataMain],
            report.Services.Select(check => check.Service));
        Assert.All(report.Services, check => Assert.True(check.Available));
        Assert.All(report.Services, check => Assert.Null(check.Kind));
        // The checks run one after another in this test, because the fakes answer at once, so each saw its own step.
        Assert.Equal(
            [TimeSpan.FromMilliseconds(400), TimeSpan.FromMilliseconds(200), TimeSpan.FromMilliseconds(1800)],
            report.Services.Select(check => check.ResponseTime!.Value));
        Assert.Equal(clock.UtcNow, report.CheckedAt);
    }

    [Fact]
    public async Task EachServiceHasItsOwnTimeLimit()
    {
        var report = await CheckAsync(WithFallback);

        Assert.Equal(
            [OpenMeteoForecastClient.Timeout, OpenMeteoGeocodingClient.Timeout, TimeSpan.FromSeconds(6), TimeSpan.FromSeconds(3)],
            report.Services.Select(check => check.TimeLimit));
    }

    [Fact]
    public async Task WithAFallbackServer_BothMapDataServersAreChecked()
    {
        var report = await CheckAsync(WithFallback);

        Assert.Equal(CheckedService.MapDataFallback, report.Services[3].Service);
        Assert.Equal(
            [MapDataServerRole.Main, MapDataServerRole.Fallback],
            mapPlaces.Calls.Select(call => call.Server.Role));
    }

    [Theory]
    [InlineData(FailureKind.Timeout, null)]
    [InlineData(FailureKind.Network, null)]
    [InlineData(FailureKind.UnexpectedStatus, 502)]
    [InlineData(FailureKind.InvalidResponse, 200)]
    public async Task AFailingService_IsUnavailableWithItsKindAndStatus(FailureKind kind, int? statusCode)
    {
        forecast.Failure = new ExternalServiceException(ExternalService.Forecast, kind, statusCode);

        var report = await CheckAsync(MainOnly);

        var check = report.Services[0];
        Assert.False(check.Available);
        Assert.Null(check.ResponseTime);
        Assert.Equal(kind, check.Kind);
        Assert.Equal(statusCode, check.StatusCode);
        Assert.All(report.Services.Skip(1), other => Assert.True(other.Available));
    }

    [Fact]
    public async Task OneMapDataServerFailing_DoesNotAffectTheOther()
    {
        mapPlaces.Fail(MapDataServerRole.Main, FailureKind.Network);

        var report = await CheckAsync(WithFallback);

        Assert.False(report.Services[2].Available);
        Assert.Equal(FailureKind.Network, report.Services[2].Kind);
        Assert.True(report.Services[3].Available);
    }

    [Fact]
    public async Task TheChecksOwnDeadline_CountsAsATimeout()
    {
        using var deadline = new CancellationTokenSource();
        geocoding.OnCall = () =>
        {
            deadline.Cancel();
            throw new OperationCanceledException(deadline.Token);
        };

        var report = await CreateService(MainOnly).CheckAsync(deadline.Token);

        Assert.False(report.Services[1].Available);
        Assert.Equal(FailureKind.Timeout, report.Services[1].Kind);
    }

    [Fact]
    public async Task TheRequests_UseTheFixedPointTodayAndTheFixedSearch()
    {
        await CheckAsync(MainOnly);

        Assert.Equal(
            [(ServiceStatusService.CheckLatitude, ServiceStatusService.CheckLongitude, new DateOnly(2026, 11, 30), new DateOnly(2026, 11, 30))],
            forecast.Calls);
        Assert.Equal(["Vilnius"], geocoding.SearchTexts);
        Assert.Empty(geocoding.GetIds);
        var map = Assert.Single(mapPlaces.Calls);
        Assert.Equal((54.6872, 25.2797, 1), (map.Latitude, map.Longitude, map.RadiusKm));
        Assert.Equal(["amenity=townhall"], map.Tags);
        Assert.Equal(TimeSpan.FromSeconds(6), map.Timeout);
    }

    private Task<ServiceStatusReport> CheckAsync(MapDataOptions options) =>
        CreateService(options).CheckAsync(CancellationToken.None);

    private ServiceStatusService CreateService(MapDataOptions options) =>
        new(forecast, geocoding, mapPlaces, Options.Create(options), new ForecastPeriod(clock), clock);
}
