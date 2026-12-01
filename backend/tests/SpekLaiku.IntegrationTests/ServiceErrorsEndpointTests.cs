using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SpekLaiku.Api.Clients;
using SpekLaiku.Api.Data;
using SpekLaiku.Api.Entities;

namespace SpekLaiku.IntegrationTests;

/// <summary>
/// <c>GET /api/admin/service-errors</c> (feature 015 contracts/service-status-api.md, spec FR-008). Other tests record
/// errors into the same table, so each test moves the clock to a time of its own far ahead: every other row is then
/// older than 30 days and not listed. Each test removes its rows and puts the clock back. Authorization is in
/// <c>ServiceStatusAuthorizationTests</c>.
/// </summary>
[Collection(PostgreSqlCollection.Name)]
public class ServiceErrorsEndpointTests(PostgreSqlApiFactory factory)
{
    private const string Path = "/api/admin/service-errors";

    [Fact]
    public async Task ListsTheErrorsNewestFirstWithTheContractsFields()
    {
        await WithOwnTimeAsync(async now =>
        {
            await SeedAsync(
                new ServiceError { OccurredAtUtc = now.AddMinutes(-30), Service = ExternalService.LocationSearch, Kind = FailureKind.Network },
                new ServiceError { OccurredAtUtc = now.AddMinutes(-20), Service = ExternalService.MapData, Server = MapDataServerRole.Main, Kind = FailureKind.UnexpectedStatus, StatusCode = 502 },
                new ServiceError { OccurredAtUtc = now.AddMinutes(-10), Service = ExternalService.Forecast, Kind = FailureKind.Timeout });

            var body = await GetAsync();

            Assert.Equal(3, body.GetProperty("total").GetInt32());
            var errors = body.GetProperty("errors").EnumerateArray().ToList();
            Assert.Equal(["forecast", "mapData", "locationSearch"], errors.Select(error => error.GetProperty("service").GetString()));
            var map = errors[1];
            Assert.Equal(
                ["occurredAt", "service", "server", "kind", "statusCode"],
                map.EnumerateObject().Select(property => property.Name));
            Assert.Equal(now.AddMinutes(-20), map.GetProperty("occurredAt").GetDateTime(), TimeSpan.FromMilliseconds(1));
            Assert.Equal("main", map.GetProperty("server").GetString());
            Assert.Equal("unexpectedStatus", map.GetProperty("kind").GetString());
            Assert.Equal(502, map.GetProperty("statusCode").GetInt32());
            Assert.Equal(JsonValueKind.Null, errors[0].GetProperty("server").ValueKind);
            Assert.Equal(JsonValueKind.Null, errors[0].GetProperty("statusCode").ValueKind);
            Assert.Equal("timeout", errors[0].GetProperty("kind").GetString());
        });
    }

    [Fact]
    public async Task ShowsTheNewest50AndCountsThemAll()
    {
        await WithOwnTimeAsync(async now =>
        {
            var seeded = Enumerable.Range(1, 51)
                .Select(minutes => new ServiceError
                {
                    OccurredAtUtc = now.AddMinutes(-minutes),
                    Service = ExternalService.Forecast,
                    Kind = FailureKind.Network
                })
                .ToArray();
            await SeedAsync(seeded);

            var body = await GetAsync();

            Assert.Equal(51, body.GetProperty("total").GetInt32());
            var times = body.GetProperty("errors").EnumerateArray()
                .Select(error => error.GetProperty("occurredAt").GetDateTime())
                .ToList();
            Assert.Equal(50, times.Count);
            Assert.Equal(times.OrderDescending(), times);
            Assert.DoesNotContain(times, time => Math.Abs((time - now.AddMinutes(-51)).TotalMilliseconds) < 1);
        });
    }

    [Fact]
    public async Task ErrorsOlderThan30Days_AreNotListed()
    {
        await WithOwnTimeAsync(async now =>
        {
            await SeedAsync(
                new ServiceError { OccurredAtUtc = now.AddDays(-31), Service = ExternalService.Forecast, Kind = FailureKind.Network },
                new ServiceError { OccurredAtUtc = now.AddDays(-29), Service = ExternalService.Forecast, Kind = FailureKind.Timeout });

            var body = await GetAsync();

            Assert.Equal(1, body.GetProperty("total").GetInt32());
            Assert.Equal("timeout", Assert.Single(body.GetProperty("errors").EnumerateArray()).GetProperty("kind").GetString());
        });
    }

    [Fact]
    public async Task NoError_GivesAnEmptyList()
    {
        await WithOwnTimeAsync(async _ =>
        {
            var body = await GetAsync();

            Assert.Equal(0, body.GetProperty("total").GetInt32());
            Assert.Empty(body.GetProperty("errors").EnumerateArray());
        });
    }

    // A time of this test's own, years ahead, so only its rows are within the last 30 days.
    private async Task WithOwnTimeAsync(Func<DateTime, Task> test)
    {
        var before = factory.Clock.UtcNow;
        var now = new DateTime(2035, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddHours(Random.Shared.Next(0, 100_000));
        factory.Clock.UtcNow = new DateTimeOffset(now);
        try
        {
            await test(now);
        }
        finally
        {
            factory.Clock.UtcNow = before;
            await RemoveFromAsync(now.AddDays(-40));
        }
    }

    private async Task SeedAsync(params ServiceError[] errors)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        db.ServiceErrors.AddRange(errors);
        await db.SaveChangesAsync();
    }

    private async Task RemoveFromAsync(DateTime from)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await db.ServiceErrors.Where(error => error.OccurredAtUtc >= from).ExecuteDeleteAsync();
    }

    private async Task<JsonElement> GetAsync()
    {
        using var admin = await factory.CreateSignedInClientAsync("Administrator");
        using var response = await admin.GetAsync(Path);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var document = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return document.RootElement.Clone();
    }
}
