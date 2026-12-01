using System.Net;
using System.Net.Http.Json;
using SpekLaiku.Api.Entities;
using SpekLaiku.Api.Services;

namespace SpekLaiku.IntegrationTests;

/// <summary>
/// Only the owner can move or remove an entry of a saved plan (feature 013 spec User Story 4, FR-001; contracts/
/// plan-alternatives-api.md; constitution III). Every refused request is answered before the weather service is
/// contacted, carries no plan data and leaves the stored plan exactly as it was.
/// </summary>
[Collection(PostgreSqlCollection.Name)]
public sealed class PlanScheduleChangesAuthorizationTests : IDisposable
{
    private const string PlanName = "Owner's weekend with alternatives";

    private static readonly CheckedPlanActivity Kayaking =
        SavedPlanSeed.Outdoor("Kayaking", Guid.Parse("13000000-0000-4000-8000-000000000031"), maxWind: 8);

    private readonly PostgreSqlApiFactory factory;
    private readonly SavedPlanSeed seed;
    private readonly DateTimeOffset clockBefore;

    public PlanScheduleChangesAuthorizationTests(PostgreSqlApiFactory factory)
    {
        this.factory = factory;
        seed = new SavedPlanSeed(factory);
        clockBefore = factory.Clock.UtcNow;
        factory.Clock.UtcNow = ScheduleScenario.Now;
    }

    public static TheoryData<string> Actions => ["move", "remove"];

    public void Dispose() => factory.Clock.UtcNow = clockBefore;

    [Theory]
    [MemberData(nameof(Actions))]
    public async Task Owner_IsAllowed(string action)
    {
        var (owner, _, id) = await OwnedPlanAsync();
        var version = (await seed.StoredAsync(id)).Version;

        using var response = await SendAsync(owner, action, id, version);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Theory]
    [MemberData(nameof(Actions))]
    public async Task Visitor_Gets401AndNothingChanges(string action)
    {
        var (_, _, id) = await OwnedPlanAsync();
        var stored = await seed.StoredAsync(id);
        using var visitor = factory.CreateHttpsClient();
        var calls = factory.Forecast.Calls;

        using var response = await SendAsync(visitor, action, id, stored.Version);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal(string.Empty, await response.Content.ReadAsStringAsync());
        Assert.Equal(calls, factory.Forecast.Calls);
        Assert.Equal(stored, await seed.StoredAsync(id));
    }

    [Theory]
    [MemberData(nameof(Actions))]
    public async Task Administrator_Gets403AndNothingChanges(string action) =>
        await AssertRefusedAsync(action, await factory.CreateSignedInClientAsync("Administrator"));

    [Theory]
    [MemberData(nameof(Actions))]
    public async Task SuspendedUser_Gets403AndNothingChanges(string action) =>
        await AssertRefusedAsync(action, await factory.CreateSignedInClientAsync(status: AccountStatus.Suspended));

    [Theory]
    [MemberData(nameof(Actions))]
    public async Task AnotherRegisteredUser_Gets403AndNothingChanges(string action) =>
        await AssertRefusedAsync(action, await factory.CreateSignedInClientAsync());

    [Theory]
    [MemberData(nameof(Actions))]
    public async Task UnknownPlan_Gets404WithTheMessage(string action)
    {
        using var client = await factory.CreateSignedInClientAsync();
        var calls = factory.Forecast.Calls;

        using var response = await SendAsync(client, action, Guid.NewGuid(), 1);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Contains("This plan no longer exists.", await response.Content.ReadAsStringAsync());
        Assert.Equal(calls, factory.Forecast.Calls);
    }

    private async Task AssertRefusedAsync(string action, HttpClient caller)
    {
        using (caller)
        {
            var (_, location, id) = await OwnedPlanAsync();
            var stored = await seed.StoredAsync(id);
            var calls = factory.Forecast.Calls;

            using var response = await SendAsync(caller, action, id, stored.Version);

            Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
            var body = await response.Content.ReadAsStringAsync();
            Assert.DoesNotContain(PlanName, body);
            Assert.DoesNotContain(location.Name, body);
            Assert.DoesNotContain(Kayaking.Name, body);
            Assert.DoesNotContain("scheduled", body);
            Assert.Equal(calls, factory.Forecast.Calls);
            Assert.Equal(stored, await seed.StoredAsync(id));
        }
    }

    // A move to 13 Nov 10:00, a calm slot, or a remove of the only entry.
    private static Task<HttpResponseMessage> SendAsync(HttpClient client, string action, Guid id, uint version) =>
        action == "move"
            ? client.PostAsJsonAsync($"/api/plans/{id}/schedule/0/move", new { version, date = "2026-11-13", startTime = "10:00" })
            : client.PostAsJsonAsync($"/api/plans/{id}/schedule/0/remove", new { version });

    /// <summary>
    /// A plan owned by a signed-in user, at its own location: Kayaking at 10:00 on 12 Nov in 9 m/s wind, with 13 Nov
    /// calm.
    /// </summary>
    private async Task<(HttpClient Owner, PlaceLocation Location, Guid Id)> OwnedPlanAsync()
    {
        var (user, client) = await factory.CreateSignedInUserAsync();
        var location = SavedPlanSeed.NewLocation();
        var id = await seed.InsertAsync(
            user.Id,
            location,
            [SavedPlanSeed.PlanDate, SavedPlanSeed.PlanDate.AddDays(1)],
            [Kayaking],
            [SavedPlanSeed.Entry(0, Kayaking, SavedPlanSeed.PlanDate, new TimeOnly(10, 0), new TimeOnly(12, 0))],
            name: PlanName);
        var windy = new[] { 10, 11 }.Aggregate(
            SavedPlanSeed.CalmForecast(),
            (forecast, hour) => FakeForecastClient.WithHour(forecast, SavedPlanSeed.PlanDate, hour, 10.0, 0.0, 9.0));
        factory.Forecast.Script(location.Latitude, location.Longitude, windy);
        return (client, location, id);
    }
}
