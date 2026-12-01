using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using SpekLaiku.Api;
using SpekLaiku.Api.Clients;
using SpekLaiku.Api.Entities;
using SpekLaiku.Api.Services;

namespace SpekLaiku.IntegrationTests;

/// <summary>
/// Moves and removes the server refuses (feature 013 spec FR-009, FR-010, FR-016, FR-017, SC-003; contracts/
/// plan-alternatives-api.md): a plan changed since its check, a slot that no longer fits, an entry that has started,
/// invalid requests, a weather service failure and the request limit. After every refusal the stored plan is exactly
/// as it was.
/// </summary>
[Collection(PostgreSqlCollection.Name)]
public sealed class PlanScheduleChangeConflictTests : IDisposable
{
    private static readonly Guid KayakingId = Guid.Parse("13000000-0000-4000-8000-000000000011");

    private static readonly CheckedPlanActivity Kayaking = SavedPlanSeed.Outdoor("Kayaking", KayakingId, maxWind: 8);

    private static readonly DateOnly PlanDate = SavedPlanSeed.PlanDate;

    private readonly PostgreSqlApiFactory factory;
    private readonly SavedPlanSeed seed;
    private readonly DateTimeOffset clockBefore;

    public PlanScheduleChangeConflictTests(PostgreSqlApiFactory factory)
    {
        this.factory = factory;
        seed = new SavedPlanSeed(factory);
        clockBefore = factory.Clock.UtcNow;
        factory.Clock.UtcNow = ScheduleScenario.Now;
    }

    public void Dispose() => factory.Clock.UtcNow = clockBefore;

    [Fact]
    public async Task AnOlderVersion_IsRefusedAsPlanChanged()
    {
        var (client, _, id) = await WindyKayakingPlanAsync();
        var stored = await seed.StoredAsync(id);

        var (status, body) = await SavedPlanSeed.MoveAsync(client, id, 0, stored.Version + 1, "2026-11-12", "08:00");

        AssertConflict(status, body, "planChanged", "This plan was changed since it was checked. It is checked again now.");
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Fact]
    public async Task ARenameAfterTheCheck_IsAChangeToo()
    {
        var (client, _, id) = await WindyKayakingPlanAsync();
        var version = await SavedPlanSeed.VersionAsync(client, id);
        using var rename = await client.PutAsJsonAsync($"/api/plans/{id}/name", new { name = "Renamed" });
        var stored = await seed.StoredAsync(id);

        var (status, body) = await SavedPlanSeed.MoveAsync(client, id, 0, version, "2026-11-12", "08:00");

        Assert.Equal(HttpStatusCode.OK, rename.StatusCode);
        AssertConflict(status, body, "planChanged", "This plan was changed since it was checked. It is checked again now.");
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Fact]
    public async Task TheVersionARenameAnswers_AllowsTheNextMove()
    {
        var (client, _, id) = await WindyKayakingPlanAsync();
        await SavedPlanSeed.VersionAsync(client, id);
        using var rename = await client.PutAsJsonAsync($"/api/plans/{id}/name", new { name = "Renamed" });
        var renamed = await rename.Content.ReadFromJsonAsync<JsonElement>();

        var (status, _) = await SavedPlanSeed.MoveAsync(
            client, id, 0, renamed.GetProperty("version").GetUInt32(), "2026-11-12", "08:00");

        Assert.Equal(HttpStatusCode.OK, status);
    }

    [Theory]
    [InlineData("2026-11-12", "11:00")] // 11:00 is too windy
    [InlineData("2026-11-12", "15:00")] // ends at 17:00, after sunset
    [InlineData("2026-11-12", "08:30")] // not a whole hour
    [InlineData("2026-11-20", "10:00")] // not a plan date
    public async Task ASlotThatDoesNotFit_IsRefusedAsNoLongerFitting(string date, string startTime)
    {
        var (client, _, id) = await WindyKayakingPlanAsync();
        var version = await SavedPlanSeed.VersionAsync(client, id);
        var stored = await seed.StoredAsync(id);

        var (status, body) = await SavedPlanSeed.MoveAsync(client, id, 0, version, date, startTime);

        AssertConflict(status, body, "noLongerFits", "This alternative no longer fits the forecast. Choose another.");
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Fact]
    public async Task AnEntryThatHasStarted_CannotBeMoved()
    {
        var (client, _, id) = await WindyKayakingPlanAsync();
        var version = await SavedPlanSeed.VersionAsync(client, id);
        var stored = await seed.StoredAsync(id);
        // 10:30 in Vilnius on 12 Nov: Kayaking started at 10:00.
        factory.Clock.UtcNow = new DateTimeOffset(2026, 11, 12, 8, 30, 0, TimeSpan.Zero);

        var (status, body) = await SavedPlanSeed.MoveAsync(client, id, 0, version, "2026-11-12", "13:00");

        AssertConflict(status, body, "noLongerFits", "This alternative no longer fits the forecast. Choose another.");
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Fact]
    public async Task AnIndexOutsideTheSchedule_IsAValidationError()
    {
        var (client, _, id) = await WindyKayakingPlanAsync();
        var stored = await seed.StoredAsync(id);

        var (status, body) = await SavedPlanSeed.MoveAsync(client, id, 1, stored.Version, "2026-11-12", "08:00");

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.True(body.GetProperty("errors").TryGetProperty("entryIndex", out _));
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Theory]
    [InlineData(null, "2026-11-12", "08:00", "version")]
    [InlineData(1u, null, "08:00", "date")]
    [InlineData(1u, "2026-11-12", null, "startTime")]
    [InlineData(1u, "2026-11-12", "8 o'clock", "startTime")]
    public async Task AMissingOrMalformedField_IsAValidationErrorOnIt(
        uint? version, string? date, string? startTime, string field)
    {
        var (client, _, id) = await WindyKayakingPlanAsync();
        var stored = await seed.StoredAsync(id);

        var (status, body) = await SavedPlanSeed.MoveAsync(client, id, 0, version, date, startTime);

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.True(body.GetProperty("errors").TryGetProperty(field, out _), body.GetRawText());
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Fact]
    public async Task AMalformedDate_IsABadRequest()
    {
        var (client, _, id) = await WindyKayakingPlanAsync();
        var stored = await seed.StoredAsync(id);

        var (status, _) = await SavedPlanSeed.MoveAsync(client, id, 0, stored.Version, "12/11/2026", "08:00");

        Assert.Equal(HttpStatusCode.BadRequest, status);
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Fact]
    public async Task AWeatherServiceFailure_Is503_AndIsRecorded()
    {
        var (client, location, id) = await WindyKayakingPlanAsync();
        factory.Forecast.ScriptFailure(location.Latitude, location.Longitude, FailureKind.Timeout);
        var stored = await seed.StoredAsync(id);
        var lastError = await ServiceErrorRows.LastIdAsync(factory);

        var (status, body) = await SavedPlanSeed.MoveAsync(client, id, 0, stored.Version, "2026-11-12", "08:00");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, status);
        Assert.Equal("forecast", body.GetProperty("service").GetString());
        var recorded = Assert.Single(await ServiceErrorRows.AddedAfterAsync(factory, lastError));
        Assert.Equal(ExternalService.Forecast, recorded.Service);
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Fact]
    public async Task TheRequestLimit_RefusesTheNextMove()
    {
        var user = await factory.CreateUserAsync();
        var location = SavedPlanSeed.NewLocation();
        var id = await InsertKayakingAsync(user.Id, location);
        var forecast = new FakeForecastClient();
        forecast.Script(location.Latitude, location.Longitude, Windy(SavedPlanSeed.CalmForecast(), PlanDate, 10, 11));
        await using var host = CreateHost(forecast, permitLimit: "1");
        using var client = await SignedInClientAsync(host, user.Email!);
        var stored = await seed.StoredAsync(id);

        // The first move is refused as invalid but still counts; the second is over the limit.
        Assert.Equal(HttpStatusCode.BadRequest, (await SavedPlanSeed.MoveAsync(client, id, 5, stored.Version, "2026-11-12", "08:00")).Status);
        var (status, body) = await SavedPlanSeed.MoveAsync(client, id, 0, stored.Version, "2026-11-12", "08:00");

        Assert.Equal(HttpStatusCode.TooManyRequests, status);
        Assert.Equal("Too many requests. Wait a minute and try again.", body.GetProperty("detail").GetString());
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    // --- Remove from schedule ---

    [Fact]
    public async Task Remove_WithAnOlderVersion_IsRefusedAsPlanChanged()
    {
        var (client, _, id) = await WindyKayakingPlanAsync();
        var stored = await seed.StoredAsync(id);

        var (status, body) = await SavedPlanSeed.RemoveAsync(client, id, 0, stored.Version + 1);

        AssertConflict(status, body, "planChanged", "This plan was changed since it was checked. It is checked again now.");
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Fact]
    public async Task Remove_OfAnEntryThatHasStarted_IsRefused()
    {
        var (client, _, id) = await WindyKayakingPlanAsync();
        var stored = await seed.StoredAsync(id);
        factory.Clock.UtcNow = new DateTimeOffset(2026, 11, 12, 8, 30, 0, TimeSpan.Zero);

        var (status, body) = await SavedPlanSeed.RemoveAsync(client, id, 0, stored.Version);

        AssertConflict(status, body, "started", "This activity has already started. It cannot be removed.");
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Fact]
    public async Task Remove_OutsideTheSchedule_OrWithoutAVersion_IsAValidationError()
    {
        var (client, _, id) = await WindyKayakingPlanAsync();
        var stored = await seed.StoredAsync(id);

        var (outside, outsideBody) = await SavedPlanSeed.RemoveAsync(client, id, 3, stored.Version);
        var (missing, missingBody) = await SavedPlanSeed.RemoveAsync(client, id, 0, null);

        Assert.Equal(HttpStatusCode.BadRequest, outside);
        Assert.True(outsideBody.GetProperty("errors").TryGetProperty("entryIndex", out _));
        Assert.Equal(HttpStatusCode.BadRequest, missing);
        Assert.True(missingBody.GetProperty("errors").TryGetProperty("version", out _));
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Fact]
    public async Task TheRequestLimit_RefusesTheNextRemove()
    {
        var user = await factory.CreateUserAsync();
        var id = await InsertKayakingAsync(user.Id, SavedPlanSeed.NewLocation());
        await using var host = CreateHost(new FakeForecastClient(), permitLimit: "1");
        using var client = await SignedInClientAsync(host, user.Email!);
        var stored = await seed.StoredAsync(id);

        Assert.Equal(HttpStatusCode.BadRequest, (await SavedPlanSeed.RemoveAsync(client, id, 5, stored.Version)).Status);
        var (status, _) = await SavedPlanSeed.RemoveAsync(client, id, 0, stored.Version);

        Assert.Equal(HttpStatusCode.TooManyRequests, status);
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    private static void AssertConflict(HttpStatusCode status, JsonElement body, string code, string detail)
    {
        Assert.Equal(HttpStatusCode.Conflict, status);
        Assert.Equal(code, body.GetProperty("code").GetString());
        Assert.Equal(detail, body.GetProperty("detail").GetString());
    }

    // Kayaking (wind up to 8 m/s, daylight) 10:00 to 12:00 on 12 Nov, with 9 m/s at 10:00 and 11:00.
    private async Task<(HttpClient Client, PlaceLocation Location, Guid Id)> WindyKayakingPlanAsync()
    {
        var (user, client) = await factory.CreateSignedInUserAsync();
        var location = SavedPlanSeed.NewLocation();
        var id = await InsertKayakingAsync(user.Id, location);
        factory.Forecast.Script(location.Latitude, location.Longitude, Windy(SavedPlanSeed.CalmForecast(), PlanDate, 10, 11));
        return (client, location, id);
    }

    private Task<Guid> InsertKayakingAsync(string ownerId, PlaceLocation location) =>
        seed.InsertAsync(
            ownerId,
            location,
            [PlanDate, PlanDate.AddDays(1)],
            [Kayaking],
            [SavedPlanSeed.Entry(0, Kayaking, PlanDate, new TimeOnly(10, 0), new TimeOnly(12, 0))]);

    private static HourlyForecast Windy(HourlyForecast forecast, DateOnly date, params int[] hours) =>
        hours.Aggregate(forecast, (windy, hour) => FakeForecastClient.WithHour(windy, date, hour, 10.0, 0.0, 9.0));

    // A host with a low request limit and its own weather service, as PlanCheckFailureTests builds; the database and
    // the clock are the collection's.
    private WebApplicationFactory<Program> CreateHost(FakeForecastClient forecast, string permitLimit) =>
        factory.WithWebHostBuilder(builder =>
        {
            builder.UseSetting("RateLimiting:PlanSetup:PermitLimit", permitLimit);
            builder.ConfigureTestServices(services =>
            {
                services.RemoveAll<IGeocodingClient>();
                services.AddSingleton<IGeocodingClient>(new FakeGeocodingClient());
                services.RemoveAll<IForecastClient>();
                services.AddSingleton<IForecastClient>(forecast);
                services.RemoveAll<IMapPlacesClient>();
                services.AddSingleton<IMapPlacesClient>(new FakeMapPlacesClient());
            });
        });

    private static async Task<HttpClient> SignedInClientAsync(WebApplicationFactory<Program> host, string email)
    {
        var client = host.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            AllowAutoRedirect = false
        });
        using var signIn = await client.PostAsync(
            $"{TestSignInStartupFilter.Path}?email={Uri.EscapeDataString(email)}", content: null);
        Assert.Equal(HttpStatusCode.NoContent, signIn.StatusCode);
        return client;
    }
}
