using System.Data.Common;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using SpekLaiku.Api;
using SpekLaiku.Api.Clients;
using SpekLaiku.Api.Data;
using SpekLaiku.Api.Entities;
using SpekLaiku.Api.Services;

namespace SpekLaiku.IntegrationTests;

/// <summary>
/// The recorder keeps at most 30 days and 500 rows, removing the rest when an error is recorded, and never throws
/// (feature 015 spec FR-011, FR-012, SC-005; research sections 3 and 4). Other tests record errors into the same table,
/// so these tests check their own rows by id, never the table's contents apart from its size limit.
/// </summary>
[Collection(PostgreSqlCollection.Name)]
public class ServiceErrorRetentionTests(PostgreSqlApiFactory factory)
{
    private const string Category = "SpekLaiku.Api.Services.ServiceErrorRecorder";

    private IServiceErrorRecorder Recorder => factory.Services.GetRequiredService<IServiceErrorRecorder>();

    [Fact]
    public async Task RowsOlderThan30Days_AreRemovedWhenAnErrorIsRecorded()
    {
        var now = factory.Clock.UtcNow.UtcDateTime;
        var old = await SeedAsync(now.AddDays(-31), now.AddDays(-30).AddMinutes(-1));
        var recent = await SeedAsync(now.AddDays(-29));

        await Recorder.RecordAsync(new ExternalServiceException(ExternalService.Forecast, FailureKind.Timeout), null);

        Assert.Empty(await ExistingAsync(old));
        Assert.Equal(recent, await ExistingAsync(recent));
        var newest = await NewestAsync();
        // PostgreSQL keeps microseconds, the clock keeps ticks.
        Assert.Equal(now, newest.OccurredAtUtc, TimeSpan.FromMilliseconds(1));
        Assert.Equal(ExternalService.Forecast, newest.Service);
        Assert.Equal(FailureKind.Timeout, newest.Kind);
    }

    [Fact]
    public async Task OnlyTheNewest500AreKept()
    {
        var now = factory.Clock.UtcNow.UtcDateTime;
        var seeded = await SeedAsync(
            Enumerable.Range(0, ServiceErrorRetention.MaxKept).Select(index => now.AddDays(-20).AddSeconds(index)).ToArray());
        try
        {
            await Recorder.RecordAsync(
                new ExternalServiceException(ExternalService.MapData, FailureKind.UnexpectedStatus, 502),
                MapDataServerRole.Main);

            Assert.Equal(ServiceErrorRetention.MaxKept, await CountAsync());
            Assert.Empty(await ExistingAsync([seeded[0]]));
            var newest = await NewestAsync();
            Assert.Equal(MapDataServerRole.Main, newest.Server);
            Assert.Equal(502, newest.StatusCode);
        }
        finally
        {
            // A full table would remove the rows later tests record at an earlier test-clock time, so it is emptied of
            // this test's rows again.
            await RemoveAsync(seeded);
        }
    }

    private async Task RemoveAsync(long[] ids)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await db.ServiceErrors.Where(error => ids.Contains(error.Id)).ExecuteDeleteAsync();
    }

    [Fact]
    public async Task AServerIsKeptOnlyForMapData()
    {
        await Recorder.RecordAsync(
            new ExternalServiceException(ExternalService.LocationSearch, FailureKind.Network),
            MapDataServerRole.Main);

        var newest = await NewestAsync();
        Assert.Equal(ExternalService.LocationSearch, newest.Service);
        Assert.Null(newest.Server);
        Assert.Null(newest.StatusCode);
    }

    [Fact]
    public async Task ADatabaseFailure_IsLoggedOnceAndNotThrown()
    {
        var logs = new CapturingLoggerProvider();
        await using var host = factory.WithWebHostBuilder(builder => builder
            .ConfigureLogging(logging => logging
                .AddProvider(logs)
                .AddFilter<CapturingLoggerProvider>(null, LogLevel.Trace))
            .ConfigureTestServices(services =>
                services.ConfigureDbContext<ApplicationDbContext>(options =>
                    options.AddInterceptors(new FailOnServiceErrorInsert()))));
        var recorder = host.Services.GetRequiredService<IServiceErrorRecorder>();

        await recorder.RecordAsync(new ExternalServiceException(ExternalService.Forecast, FailureKind.Network), null);

        var entry = Assert.Single(logs.Entries, entry => entry.StartsWith(Category + " ", StringComparison.Ordinal));
        Assert.Contains("Warning: Service error could not be recorded:", entry);
        Assert.DoesNotContain(FailOnServiceErrorInsert.Message, entry);
    }

    // Feature 015 spec FR-011, SC-006: the user's request ends exactly as without recording.
    [Fact]
    public async Task ADatabaseFailureWhileRecording_LeavesTheUsersAnswerUnchanged()
    {
        var text = $"Recording failure {Guid.NewGuid():N}";
        factory.Geocoding.ScriptFailure(text, FailureKind.Timeout);
        await using var host = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            services.ConfigureDbContext<ApplicationDbContext>(options =>
                options.AddInterceptors(new FailOnServiceErrorInsert()))));
        using var client = host.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost")
        });

        using var response = await client.GetAsync($"/api/locations?query={Uri.EscapeDataString(text)}");

        Assert.Equal(System.Net.HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Contains("Location search is unavailable. Try again later.", await response.Content.ReadAsStringAsync());
    }

    // Feature 015 code review: a slow database holds the user's request back for at most the recorder's time limit.
    [Fact]
    public async Task ASlowDatabase_IsGivenUpAfterTheTimeLimit()
    {
        var logs = new CapturingLoggerProvider();
        await using var host = factory.WithWebHostBuilder(builder => builder
            .ConfigureLogging(logging => logging
                .AddProvider(logs)
                .AddFilter<CapturingLoggerProvider>(null, LogLevel.Trace))
            .ConfigureTestServices(services =>
                services.ConfigureDbContext<ApplicationDbContext>(options =>
                    options.AddInterceptors(new StallServiceErrorInsert()))));
        var recorder = host.Services.GetRequiredService<IServiceErrorRecorder>();
        var lastId = await ServiceErrorRows.LastIdAsync(factory);
        var started = System.Diagnostics.Stopwatch.StartNew();

        await recorder.RecordAsync(new ExternalServiceException(ExternalService.Forecast, FailureKind.Network), null);

        Assert.True(
            started.Elapsed < ServiceErrorRecorder.TimeLimit + TimeSpan.FromSeconds(3),
            $"Recording took {started.Elapsed}.");
        var entry = Assert.Single(logs.Entries, entry => entry.StartsWith(Category + " ", StringComparison.Ordinal));
        Assert.Contains("Warning: Service error could not be recorded:", entry);
        Assert.Empty(await ServiceErrorRows.AddedAfterAsync(factory, lastId));
    }

    private async Task<long[]> SeedAsync(params DateTime[] times)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var rows = times
            .Select(time => new ServiceError
            {
                OccurredAtUtc = time,
                Service = ExternalService.Forecast,
                Kind = FailureKind.Network
            })
            .ToList();
        db.ServiceErrors.AddRange(rows);
        await db.SaveChangesAsync();
        return rows.Select(row => row.Id).ToArray();
    }

    private async Task<long[]> ExistingAsync(long[] ids)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await db.ServiceErrors.AsNoTracking()
            .Where(error => ids.Contains(error.Id))
            .OrderBy(error => error.Id)
            .Select(error => error.Id)
            .ToArrayAsync();
    }

    private async Task<int> CountAsync()
    {
        using var scope = factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().ServiceErrors.CountAsync();
    }

    // The tests of the collection run one at a time, so the row with the highest id is the one just recorded.
    private async Task<ServiceError> NewestAsync()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await db.ServiceErrors.AsNoTracking().OrderByDescending(error => error.Id).FirstAsync();
    }

    private sealed class FailOnServiceErrorInsert : DbCommandInterceptor
    {
        public const string Message = "Service error insert failed in the test.";

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command,
            CommandEventData eventData,
            InterceptionResult<DbDataReader> result,
            CancellationToken cancellationToken = default)
        {
            if (command.CommandText.Contains("INSERT INTO \"ServiceErrors\"", StringComparison.Ordinal))
            {
                throw new InvalidOperationException(Message);
            }

            return base.ReaderExecutingAsync(command, eventData, result, cancellationToken);
        }
    }

    // Holds the insert until the command is cancelled, as a database that does not answer would.
    private sealed class StallServiceErrorInsert : DbCommandInterceptor
    {
        public override async ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command,
            CommandEventData eventData,
            InterceptionResult<DbDataReader> result,
            CancellationToken cancellationToken = default)
        {
            if (command.CommandText.Contains("INSERT INTO \"ServiceErrors\"", StringComparison.Ordinal))
            {
                await Task.Delay(TimeSpan.FromMinutes(1), cancellationToken);
            }

            return await base.ReaderExecutingAsync(command, eventData, result, cancellationToken);
        }
    }
}
