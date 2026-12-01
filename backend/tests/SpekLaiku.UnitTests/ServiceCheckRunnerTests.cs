using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using SpekLaiku.Api.Clients;
using SpekLaiku.Api.Services;

namespace SpekLaiku.UnitTests;

/// <summary>
/// At most one live check runs at a time; requests that arrive meanwhile share its result, and a request that leaves
/// only stops waiting (feature 015 spec FR-007, research section 6).
/// </summary>
public sealed class ServiceCheckRunnerTests : IDisposable
{
    private readonly GatedForecastClient forecast = new();
    private readonly RecordingGeocodingClient geocoding = new();
    private readonly RecordingMapPlacesClient mapPlaces = new();
    private readonly ServiceProvider provider;
    private readonly ServiceCheckRunner runner;

    public ServiceCheckRunnerTests()
    {
        var clock = new FixedTimeProvider(DateTimeOffset.Parse("2026-11-30T12:05:00Z"));
        var services = new ServiceCollection();
        services.AddSingleton<IForecastClient>(forecast);
        services.AddSingleton<IGeocodingClient>(geocoding);
        services.AddSingleton<IMapPlacesClient>(mapPlaces);
        services.AddSingleton(Options.Create(new MapDataOptions { MainServer = "https://main.test/" }));
        services.AddSingleton(new ForecastPeriod(clock));
        services.AddSingleton<TimeProvider>(clock);
        services.AddScoped<ServiceStatusService>();
        provider = services.BuildServiceProvider();
        runner = new ServiceCheckRunner(provider.GetRequiredService<IServiceScopeFactory>());
    }

    [Fact]
    public async Task CallsDuringACheck_ShareItsResult()
    {
        var first = runner.RunAsync(CancellationToken.None);
        var second = runner.RunAsync(CancellationToken.None);
        await forecast.Started.Task;

        forecast.Answer();
        var reports = await Task.WhenAll(first, second);

        Assert.Same(reports[0], reports[1]);
        Assert.Equal(1, forecast.Calls);
        Assert.Single(geocoding.SearchTexts);
        Assert.Single(mapPlaces.Calls);
    }

    [Fact]
    public async Task ACallAfterTheCheckEnded_StartsANewCheck()
    {
        forecast.Answer();
        var first = await runner.RunAsync(CancellationToken.None);

        var second = await runner.RunAsync(CancellationToken.None);

        Assert.NotSame(first, second);
        Assert.Equal(2, forecast.Calls);
    }

    [Fact]
    public async Task ACallerWhoLeaves_DoesNotStopTheCheckForTheOthers()
    {
        using var leaving = new CancellationTokenSource();
        var left = runner.RunAsync(leaving.Token);
        var staying = runner.RunAsync(CancellationToken.None);
        await forecast.Started.Task;

        await leaving.CancelAsync();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => left);
        forecast.Answer();
        var report = await staying;

        Assert.True(report.Services[0].Available);
    }

    public void Dispose() => provider.Dispose();

    // Holds the forecast answer until the test releases it, so a check can be kept running.
    private sealed class GatedForecastClient : IForecastClient
    {
        private readonly TaskCompletionSource answer = new(TaskCreationOptions.RunContinuationsAsynchronously);
        private int calls;

        public TaskCompletionSource Started { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public int Calls => calls;

        public void Answer() => answer.TrySetResult();

        public async Task<HourlyForecast> GetAsync(
            double latitude,
            double longitude,
            DateOnly firstDate,
            DateOnly lastDate,
            CancellationToken cancellationToken)
        {
            Interlocked.Increment(ref calls);
            Started.TrySetResult();
            await answer.Task.WaitAsync(cancellationToken);
            return new HourlyForecast([], []);
        }
    }
}
