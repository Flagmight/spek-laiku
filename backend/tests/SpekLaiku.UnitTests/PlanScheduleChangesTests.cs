using SpekLaiku.Api.Entities;
using SpekLaiku.Api.Services;
using static SpekLaiku.UnitTests.PlanSnapshotBuilder;

namespace SpekLaiku.UnitTests;

/// <summary>
/// Moving and removing one entry of a saved plan (feature 013 spec FR-008, FR-013; research section 5). Places are
/// kept, the trips are measured again, and the setup and activities are never changed.
/// </summary>
public sealed class PlanScheduleChangesTests
{
    private static readonly DateOnly Saturday = new(2026, 11, 21);
    private static readonly DateOnly Sunday = new(2026, 11, 22);

    private static readonly CheckedPlanActivity Kayaking = new(
        Guid.Parse("aaaaaaaa-0000-0000-0000-000000000001"), "Kayaking", ActivityType.Outdoor, 1.5m, false, 8m, 1m, 0m, 25m);

    private static readonly CheckedPlanActivity Museum = new(
        Guid.Parse("aaaaaaaa-0000-0000-0000-000000000002"), "Museum", ActivityType.Indoor, 2m, false, null, null, null, null);

    private static readonly CheckedPlanActivity Picnic = new(
        Guid.Parse("aaaaaaaa-0000-0000-0000-000000000003"), "Picnic", ActivityType.Outdoor, 2m, true, 10m, 1m, 5m, 30m);

    private static readonly NearbyPlace KayakingPlace = North("Kayaking place", 0);
    private static readonly NearbyPlace MuseumPlace = North("Museum place", 10);
    private static readonly NearbyPlace PicnicPlace = North("Picnic place", 45);

    private static readonly WeatherSnapshot NewWeather = new(7m, 0m, 4m, IsIndoor: false);

    [Fact]
    public void Move_GivesTheNewDateStartWeatherAndAnEndFromTheActivitysOwnDuration()
    {
        var moved = PlanScheduleChanges.Move(Seeded(), 0, Sunday, new TimeOnly(14, 0), NewWeather);

        var kayaking = moved.Schedule.Scheduled.Single(entry => entry.ActivityName == "Kayaking");
        Assert.Equal(Sunday, kayaking.Date);
        Assert.Equal(new TimeOnly(14, 0), kayaking.StartTime);
        Assert.Equal(new TimeOnly(15, 30), kayaking.EndTime);
        Assert.Equal(NewWeather, kayaking.Weather);
        Assert.Equal(KayakingPlace, kayaking.Place);
        Assert.Equal(Kayaking.CategoryId, kayaking.CategoryId);
        Assert.Equal(0, kayaking.ActivityIndex);
    }

    [Fact]
    public void Move_LeavesEveryOtherEntrysWeatherAndTimeAsSaved()
    {
        var plan = Seeded();

        var moved = PlanScheduleChanges.Move(plan, 0, Sunday, new TimeOnly(14, 0), NewWeather);

        foreach (var name in new[] { "Museum", "Picnic" })
        {
            var before = plan.Schedule.Scheduled.Single(entry => entry.ActivityName == name);
            var after = moved.Schedule.Scheduled.Single(entry => entry.ActivityName == name);
            Assert.Equal(before with { Travel = null }, after with { Travel = null });
        }
    }

    [Fact]
    public void Move_SortsTheScheduleAndMeasuresTheTripsAgainOnTheOldAndNewDates()
    {
        // Museum moves to Sunday: on Saturday Picnic now follows Kayaking (45 km); on Sunday Museum is first.
        var moved = PlanScheduleChanges.Move(Seeded(), 1, Sunday, new TimeOnly(9, 0), NewWeather);

        Assert.Equal(
            [("Kayaking", Saturday), ("Picnic", Saturday), ("Museum", Sunday)],
            moved.Schedule.Scheduled.Select(entry => (entry.ActivityName, entry.Date)));
        Assert.Null(moved.Schedule.Scheduled[0].Travel);
        Assert.Equal(new TravelLeg("Kayaking place", 45.0m, OverLimit: true), moved.Schedule.Scheduled[1].Travel);
        Assert.Null(moved.Schedule.Scheduled[2].Travel);
        Assert.Equal(new TravelSummary(MaxDistanceKm, 1), moved.Schedule.Travel);
    }

    [Fact]
    public void Move_OfAnEntryWithoutItsActivity_IsRefused()
    {
        var plan = Seeded() with { Activities = [Museum, Picnic] };

        Assert.Throws<InvalidOperationException>(
            () => PlanScheduleChanges.Move(plan, 0, Sunday, new TimeOnly(14, 0), NewWeather));
    }

    [Fact]
    public void Remove_ListsTheEntryLastAmongTheUnscheduledAsRemoved_AndMeasuresTheNextTripAgain()
    {
        var plan = Seeded() with
        {
            Schedule = Seeded().Schedule with { Unscheduled = [new UnscheduledActivity("Bowling", UnscheduledReason.NoPlace)] }
        };

        var removed = PlanScheduleChanges.Remove(plan, 1);

        Assert.Equal(["Kayaking", "Picnic"], removed.Schedule.Scheduled.Select(entry => entry.ActivityName));
        Assert.Equal(
            [new UnscheduledActivity("Bowling", UnscheduledReason.NoPlace), new UnscheduledActivity("Museum", UnscheduledReason.Removed)],
            removed.Schedule.Unscheduled);
        Assert.Equal(new TravelLeg("Kayaking place", 45.0m, OverLimit: true), removed.Schedule.Scheduled[1].Travel);
    }

    [Fact]
    public void Remove_OfTheLastEntry_LeavesAnEmptySchedule()
    {
        var plan = Snapshot([Saturday], [Museum], Entry(0, Museum, Saturday, 13));

        var removed = PlanScheduleChanges.Remove(plan, 0);

        Assert.Empty(removed.Schedule.Scheduled);
        Assert.Equal(new TravelSummary(MaxDistanceKm, 0), removed.Schedule.Travel);
    }

    [Fact]
    public void MoveAndRemove_NeverChangeTheSetupOrTheActivities_NorTheGivenSnapshot()
    {
        var plan = Seeded();
        var savedSchedule = plan.Schedule;

        var moved = PlanScheduleChanges.Move(plan, 0, Sunday, new TimeOnly(14, 0), NewWeather);
        var removed = PlanScheduleChanges.Remove(plan, 0);

        Assert.Same(plan.Setup, moved.Setup);
        Assert.Same(plan.Activities, moved.Activities);
        Assert.Same(plan.Setup, removed.Setup);
        Assert.Same(plan.Activities, removed.Activities);
        Assert.Same(savedSchedule, plan.Schedule);
    }

    // Saturday: Kayaking 10:00, Museum 13:00 (10 km), Picnic 16:00 (35 km, over the limit). Sunday: nothing.
    private static PlanSnapshot Seeded()
    {
        var plan = Snapshot(
            [Saturday, Sunday],
            [Kayaking, Museum, Picnic],
            Entry(0, Kayaking, Saturday, 10, place: KayakingPlace),
            Entry(1, Museum, Saturday, 13, place: MuseumPlace) with { Travel = new TravelLeg("Kayaking place", 10m, false) },
            Entry(2, Picnic, Saturday, 16, place: PicnicPlace) with { Travel = new TravelLeg("Museum place", 35m, true) });
        return plan with { Schedule = plan.Schedule with { Travel = new TravelSummary(MaxDistanceKm, 1) } };
    }
}
