using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using SpekLaiku.Api.Clients;
using SpekLaiku.Api.Services;

namespace SpekLaiku.IntegrationTests;

/// <summary>
/// The alternatives of a saved plan for its owner (feature 013 spec User Stories 1 to 3, contracts/
/// plan-alternatives-api.md), against real PostgreSQL, a fixed clock and a scripted weather service. Each test seeds
/// its own plan at its own location. The clock is 14:20 in Vilnius on 10 Nov; the plan's dates are 12 and 13 Nov,
/// with daylight from 07:30 to 16:30.
/// </summary>
[Collection(PostgreSqlCollection.Name)]
public sealed class PlanAlternativesEndpointTests : IDisposable
{
    private static readonly Guid KayakingId = Guid.Parse("13000000-0000-4000-8000-000000000001");
    private static readonly Guid MuseumId = Guid.Parse("13000000-0000-4000-8000-000000000002");

    private static readonly CheckedPlanActivity Kayaking = SavedPlanSeed.Outdoor("Kayaking", KayakingId, maxWind: 8);
    private static readonly CheckedPlanActivity Museum = SavedPlanSeed.Indoor("Museum", MuseumId);

    private static readonly DateOnly PlanDate = SavedPlanSeed.PlanDate;
    private static readonly DateOnly NextDate = SavedPlanSeed.PlanDate.AddDays(1);

    private readonly PostgreSqlApiFactory factory;
    private readonly SavedPlanSeed seed;
    private readonly DateTimeOffset clockBefore;

    public PlanAlternativesEndpointTests(PostgreSqlApiFactory factory)
    {
        this.factory = factory;
        seed = new SavedPlanSeed(factory);
        clockBefore = factory.Clock.UtcNow;
        factory.Clock.UtcNow = ScheduleScenario.Now;
    }

    public void Dispose() => factory.Clock.UtcNow = clockBefore;

    // --- the check (User Story 1) ---

    [Fact]
    public async Task Check_GivesAnActivityWithAProblemItsAlternatives_InTheContractOrder()
    {
        // Kayaking 10:00 to 12:00 meets 9 m/s at 10:00 and 11:00. It needs daylight (08:00 to 16:00).
        var (client, location, id) = await KayakingPlanAsync();
        Script(location, Windy(SavedPlanSeed.CalmForecast(), PlanDate, 10, 11));

        var (status, body) = await SavedPlanSeed.CheckAsync(client, id);

        Assert.Equal(HttpStatusCode.OK, status);
        var alternatives = Entry(body, 0).GetProperty("alternatives").EnumerateArray().ToList();
        // 08:00 and 12:00 are both 2 h away and the earlier comes first; 13:00 is 3 h away.
        Assert.Equal(
            ["2026-11-12 08:00-10:00", "2026-11-12 12:00-14:00", "2026-11-12 13:00-15:00"],
            alternatives.Select(Slot));
        Assert.Equal(5.0m, alternatives[0].GetProperty("weather").GetProperty("windMs").GetDecimal());
        Assert.False(alternatives[0].GetProperty("weather").GetProperty("isIndoor").GetBoolean());
    }

    [Fact]
    public async Task Check_OffersAPlanDateWithNothingScheduled()
    {
        // The whole of 12 Nov is too windy; 13 Nov, a plan date without activities, is calm.
        var (client, location, id) = await KayakingPlanAsync();
        Script(location, Windy(SavedPlanSeed.CalmForecast(), PlanDate, [.. Enumerable.Range(6, 16)]));

        var (_, body) = await SavedPlanSeed.CheckAsync(client, id);

        Assert.Equal(
            ["2026-11-13 08:00-10:00", "2026-11-13 09:00-11:00", "2026-11-13 10:00-12:00"],
            Entry(body, 0).GetProperty("alternatives").EnumerateArray().Select(Slot));
        Assert.Single(Entry(body, 0).GetProperty("problems").EnumerateArray(), problem =>
            problem.GetProperty("rule").GetString() == "wind");
    }

    [Fact]
    public async Task Check_GivesNoAlternatives_ToAnEntryWithoutProblems_OrThatHasStarted()
    {
        var (user, client) = await factory.CreateSignedInUserAsync();
        var location = SavedPlanSeed.NewLocation();
        var id = await seed.InsertAsync(
            user.Id,
            location,
            [SavedPlanSeed.Today, PlanDate],
            [Museum, Kayaking],
            [
                SavedPlanSeed.Entry(0, Museum, SavedPlanSeed.Today, new TimeOnly(9, 0), new TimeOnly(11, 0)),
                SavedPlanSeed.Entry(1, Kayaking, PlanDate, new TimeOnly(10, 0), new TimeOnly(12, 0))
            ]);
        Script(location, SavedPlanSeed.CalmForecast());

        var (_, body) = await SavedPlanSeed.CheckAsync(client, id);

        Assert.True(Entry(body, 0).GetProperty("past").GetBoolean());
        Assert.Empty(Entry(body, 0).GetProperty("alternatives").EnumerateArray());
        Assert.Empty(Entry(body, 1).GetProperty("problems").EnumerateArray());
        Assert.Empty(Entry(body, 1).GetProperty("alternatives").EnumerateArray());
    }

    [Fact]
    public async Task Check_GivesThePlansVersion_WhichARenameChanges()
    {
        var (client, location, id) = await KayakingPlanAsync();
        Script(location, SavedPlanSeed.CalmForecast());

        var (_, before) = await SavedPlanSeed.CheckAsync(client, id);
        using var rename = await client.PutAsJsonAsync($"/api/plans/{id}/name", new { name = "Renamed" });
        var (_, after) = await SavedPlanSeed.CheckAsync(client, id);

        Assert.Equal(HttpStatusCode.OK, rename.StatusCode);
        Assert.Equal(JsonValueKind.Number, before.GetProperty("version").ValueKind);
        Assert.NotEqual(before.GetProperty("version").GetUInt32(), after.GetProperty("version").GetUInt32());
    }

    [Fact]
    public async Task Check_OfAPlanWithoutScheduledActivities_IsEmpty_WithoutAskingTheWeatherService()
    {
        var (user, client) = await factory.CreateSignedInUserAsync();
        var id = await seed.InsertAsync(user.Id, SavedPlanSeed.NewLocation(), [PlanDate], [Kayaking], []);
        var callsBefore = factory.Forecast.Calls;

        var (status, body) = await SavedPlanSeed.CheckAsync(client, id);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal("empty", body.GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, body.GetProperty("forecastUpdatedAt").ValueKind);
        Assert.Empty(body.GetProperty("entries").EnumerateArray());
        Assert.Equal(callsBefore, factory.Forecast.Calls);
    }

    // --- Accept (User Story 2) ---

    [Fact]
    public async Task Move_SavesTheNewTimeWithTheLatestWeather_AndLeavesTheOtherEntriesAsSaved()
    {
        var (client, location, id) = await KayakingAndPicnicPlanAsync();
        Script(location, Windy(SavedPlanSeed.CalmForecast(), PlanDate, 10, 11));
        var version = await SavedPlanSeed.VersionAsync(client, id);

        var (status, body) = await SavedPlanSeed.MoveAsync(client, id, 0, version, "2026-11-13", "10:00");

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(ScheduleScenario.Now, body.GetProperty("savedAt").GetDateTimeOffset());
        var scheduled = body.GetProperty("scheduled").EnumerateArray().ToList();
        Assert.Equal(
            ["Picnic 2026-11-12 13:00-15:00", "Kayaking 2026-11-13 10:00-12:00"],
            scheduled.Select(EntryText));
        Assert.Equal(5.0m, scheduled[1].GetProperty("weather").GetProperty("windMs").GetDecimal());
        // Picnic keeps the weather it was saved with, not the latest forecast.
        Assert.Equal(1.0m, scheduled[0].GetProperty("weather").GetProperty("windMs").GetDecimal());
        Assert.Equal(JsonValueKind.Null, scheduled[0].GetProperty("travel").ValueKind);
    }

    [Fact]
    public async Task Move_LeavesNoProblemForTheMovedActivity_AndChangesTheVersion()
    {
        var (client, location, id) = await KayakingAndPicnicPlanAsync();
        Script(location, Windy(SavedPlanSeed.CalmForecast(), PlanDate, 10, 11));
        var version = await SavedPlanSeed.VersionAsync(client, id);

        var (status, _) = await SavedPlanSeed.MoveAsync(client, id, 0, version, "2026-11-12", "08:00");
        var (_, check) = await SavedPlanSeed.CheckAsync(client, id);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.NotEqual(version, check.GetProperty("version").GetUInt32());
        Assert.All(
            check.GetProperty("entries").EnumerateArray(),
            entry => Assert.Empty(entry.GetProperty("problems").EnumerateArray()));
    }

    [Fact]
    public async Task Move_AnswersWithTheSavedTimeAndVersionTheNextCheckReads()
    {
        // A clock with 100 ns ticks: PostgreSQL keeps microseconds, so the answer must not carry more (code review).
        factory.Clock.UtcNow = ScheduleScenario.Now.AddTicks(1_234_567);
        var (client, location, id) = await KayakingAndPicnicPlanAsync();
        Script(location, Windy(SavedPlanSeed.CalmForecast(), PlanDate, 10, 11));
        var version = await SavedPlanSeed.VersionAsync(client, id);

        var (status, moved) = await SavedPlanSeed.MoveAsync(client, id, 0, version, "2026-11-12", "08:00");
        var (_, check) = await SavedPlanSeed.CheckAsync(client, id);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(check.GetProperty("savedAt").GetString(), moved.GetProperty("savedAt").GetString());
        Assert.Equal(check.GetProperty("version").GetUInt32(), moved.GetProperty("version").GetUInt32());
    }

    [Fact]
    public async Task Move_AcceptsAValidSlotThatWasNotAmongTheFirstThree()
    {
        // The first three are 12 Nov 08:00, 13 Nov 08:00 and 13 Nov 09:00; 13 Nov 13:00 fits too.
        var (client, location, id) = await KayakingAndPicnicPlanAsync();
        Script(location, Windy(SavedPlanSeed.CalmForecast(), PlanDate, 10, 11));
        var (_, check) = await SavedPlanSeed.CheckAsync(client, id);
        Assert.DoesNotContain(
            "2026-11-13 13:00-15:00",
            Entry(check, 0).GetProperty("alternatives").EnumerateArray().Select(Slot));

        var (status, _) = await SavedPlanSeed.MoveAsync(
            client, id, 0, check.GetProperty("version").GetUInt32(), "2026-11-13", "13:00");

        Assert.Equal(HttpStatusCode.OK, status);
    }

    // --- Remove from schedule (User Story 3) ---

    [Fact]
    public async Task Remove_ListsTheActivityAsRemoved_AndMeasuresTheNextTripAgain_WithoutAskingTheWeatherService()
    {
        var (client, location, id) = await KayakingAndPicnicPlanAsync();
        factory.Forecast.ScriptFailure(location.Latitude, location.Longitude, FailureKind.Network);
        var version = (await seed.StoredAsync(id)).Version;
        var callsBefore = factory.Forecast.Calls;

        var (status, body) = await SavedPlanSeed.RemoveAsync(client, id, 0, version);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal(ScheduleScenario.Now, body.GetProperty("savedAt").GetDateTimeOffset());
        var scheduled = Assert.Single(body.GetProperty("scheduled").EnumerateArray());
        Assert.Equal("Picnic", scheduled.GetProperty("activityName").GetString());
        Assert.Equal(JsonValueKind.Null, scheduled.GetProperty("travel").ValueKind);
        var removed = body.GetProperty("unscheduled").EnumerateArray().Last();
        Assert.Equal("Kayaking", removed.GetProperty("activityName").GetString());
        Assert.Equal("removed", removed.GetProperty("reason").GetString());
        Assert.Equal(callsBefore, factory.Forecast.Calls);
    }

    [Fact]
    public async Task RemovingTheLastScheduledActivity_LeavesAnEmptyPlan()
    {
        var (client, _, id) = await KayakingPlanAsync();
        var version = (await seed.StoredAsync(id)).Version;

        var (status, _) = await SavedPlanSeed.RemoveAsync(client, id, 0, version);
        var (_, check) = await SavedPlanSeed.CheckAsync(client, id);

        Assert.Equal(HttpStatusCode.OK, status);
        Assert.Equal("empty", check.GetProperty("status").GetString());
    }

    // Kayaking 10:00 to 12:00 and Picnic 13:00 to 15:00 on 12 Nov, both needing daylight; dates 12 and 13 Nov.
    private async Task<(HttpClient Client, PlaceLocation Location, Guid Id)> KayakingAndPicnicPlanAsync()
    {
        var picnic = SavedPlanSeed.Outdoor("Picnic", MuseumId, maxWind: 20);
        var (user, client) = await factory.CreateSignedInUserAsync();
        var location = SavedPlanSeed.NewLocation();
        var id = await seed.InsertAsync(
            user.Id,
            location,
            [PlanDate, NextDate],
            [Kayaking, picnic],
            [
                SavedPlanSeed.Entry(0, Kayaking, PlanDate, new TimeOnly(10, 0), new TimeOnly(12, 0)),
                SavedPlanSeed.Entry(
                    1, picnic, PlanDate, new TimeOnly(13, 0), new TimeOnly(15, 0), travel: new TravelLeg("Kayaking place", 0m, false))
            ]);
        return (client, location, id);
    }

    private static string EntryText(JsonElement entry) =>
        $"{entry.GetProperty("activityName").GetString()} {entry.GetProperty("date").GetString()} " +
        $"{entry.GetProperty("startTime").GetString()}-{entry.GetProperty("endTime").GetString()}";

    // A plan with Kayaking (wind up to 8 m/s, daylight) 10:00 to 12:00 on 12 Nov; its dates are 12 and 13 Nov.
    private async Task<(HttpClient Client, PlaceLocation Location, Guid Id)> KayakingPlanAsync()
    {
        var (user, client) = await factory.CreateSignedInUserAsync();
        var location = SavedPlanSeed.NewLocation();
        var id = await seed.InsertAsync(
            user.Id,
            location,
            [PlanDate, NextDate],
            [Kayaking],
            [SavedPlanSeed.Entry(0, Kayaking, PlanDate, new TimeOnly(10, 0), new TimeOnly(12, 0))]);
        return (client, location, id);
    }

    private void Script(PlaceLocation location, HourlyForecast forecast) =>
        factory.Forecast.Script(location.Latitude, location.Longitude, forecast);

    /// <summary>The forecast with 9 m/s wind in the given hours of <paramref name="date"/>.</summary>
    private static HourlyForecast Windy(HourlyForecast forecast, DateOnly date, params int[] hours) =>
        hours.Aggregate(forecast, (windy, hour) => FakeForecastClient.WithHour(windy, date, hour, 10.0, 0.0, 9.0));

    private static JsonElement Entry(JsonElement body, int index) => body.GetProperty("entries")[index];

    private static string Slot(JsonElement alternative) =>
        $"{alternative.GetProperty("date").GetString()} {alternative.GetProperty("startTime").GetString()}-" +
        alternative.GetProperty("endTime").GetString();
}
