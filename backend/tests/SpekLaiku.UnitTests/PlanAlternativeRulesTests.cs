using SpekLaiku.Api.Entities;
using SpekLaiku.Api.Services;
using static SpekLaiku.UnitTests.PlanSnapshotBuilder;

namespace SpekLaiku.UnitTests;

/// <summary>
/// Finding the alternatives of an activity with problems (feature 013 spec FR-002 to FR-005, SC-001; research
/// sections 2 and 3). Every day has calm hours from 06:00 to 22:00 unless a test gives others; places are all at the
/// same point unless a test gives others.
/// </summary>
public sealed class PlanAlternativeRulesTests
{
    private static readonly DateOnly Date = new(2026, 11, 21);
    private static readonly DateOnly OtherDate = new(2026, 11, 22);

    // The day before Date, so every hour of both dates is still to come.
    private static readonly DateTimeOffset Now = new(2026, 11, 20, 9, 0, 0, TimeSpan.FromHours(2));

    private static readonly CheckedPlanActivity Kayaking = new(
        Guid.Parse("aaaaaaaa-0000-0000-0000-000000000001"), "Kayaking", ActivityType.Outdoor, 2m, false, 8m, 1m, 0m, 25m);

    private static readonly CheckedPlanActivity Picnic = new(
        Guid.Parse("aaaaaaaa-0000-0000-0000-000000000002"), "Picnic", ActivityType.Outdoor, 2m, true, 8m, 1m, 0m, 25m);

    private static readonly CheckedPlanActivity Museum = new(
        Guid.Parse("aaaaaaaa-0000-0000-0000-000000000003"), "Museum", ActivityType.Indoor, 1.5m, false, null, null, null, null);

    [Fact]
    public void OnlySlotsWhereEveryHourMeetsTheLimits_AreOffered_NearestFirstAndEarlierOnATie()
    {
        // Wind 9 m/s from 10:00 to 14:00. Kayaking at 10:00 breaks its 8 m/s limit.
        var day = Day(Date, [.. Enumerable.Range(6, 16).Select(hour => Hour(hour, wind: hour is >= 10 and < 14 ? 9m : 3m))]);
        var plan = Snapshot([Date], [Kayaking], Entry(0, Kayaking, Date, 10));

        var alternatives = Find(plan, 0, [day]);

        // 08:00 is 2 h away; 07:00 3 h; 06:00 and 14:00 are both 4 h away, and the earlier one wins.
        Assert.Equal(
            [new TimeOnly(8, 0), new TimeOnly(7, 0), new TimeOnly(6, 0)],
            alternatives.Select(alternative => alternative.StartTime));
        Assert.All(alternatives, alternative => Assert.Equal(Date, alternative.Date));
        Assert.Equal(new TimeOnly(10, 0), alternatives[0].EndTime);
        Assert.Equal(new WeatherSnapshot(10m, 0m, 3m, IsIndoor: false), alternatives[0].Weather);
    }

    [Fact]
    public void TheEntrysOwnDateComesFirst_ThenTheOtherDatesInDateOrder()
    {
        // On Date only 07:00 to 09:00 is calm enough; OtherDate is calm all day.
        var date = Day(Date, [.. Enumerable.Range(6, 16).Select(hour => Hour(hour, wind: hour is 7 or 8 ? 3m : 9m))]);
        var plan = Snapshot([Date, OtherDate], [Kayaking], Entry(0, Kayaking, Date, 12));

        var alternatives = Find(plan, 0, [date, Day(OtherDate)]);

        Assert.Equal(
            [(Date, new TimeOnly(7, 0)), (OtherDate, new TimeOnly(6, 0)), (OtherDate, new TimeOnly(7, 0))],
            alternatives.Select(alternative => (alternative.Date, alternative.StartTime)));
    }

    [Fact]
    public void AnActivityThatRequiresDaylight_IsOnlyOfferedSlotsInDaylight()
    {
        // Daylight from 08:00 to 16:00; wind 9 m/s at 10:00 and 11:00.
        var day = Day(Date, [.. Enumerable.Range(6, 16).Select(hour => Hour(
            hour, wind: hour is 10 or 11 ? 9m : 3m, daylight: hour is >= 8 and < 16))]);
        var plan = Snapshot([Date], [Picnic], Entry(0, Picnic, Date, 10));

        var alternatives = Find(plan, 0, [day]);

        Assert.Equal(
            [new TimeOnly(8, 0), new TimeOnly(12, 0), new TimeOnly(13, 0)],
            alternatives.Select(alternative => alternative.StartTime));
    }

    [Fact]
    public void ASlotOverlappingAnotherEntry_IsNotOffered_EvenOneThatHasStarted()
    {
        // 12:30 on Date: Museum (12:00 to 14:00) has started; Kayaking at 16:00 is windy.
        var now = new DateTimeOffset(2026, 11, 21, 12, 30, 0, TimeSpan.FromHours(2));
        var day = Day(Date, [.. Enumerable.Range(13, 9).Select(hour => Hour(hour, wind: hour is 16 or 17 ? 9m : 3m))]);
        var plan = Snapshot(
            [Date],
            [Museum, Kayaking],
            Entry(0, Museum, Date, 12),
            Entry(1, Kayaking, Date, 16));

        var alternatives = Find(plan, 1, [day], now);

        Assert.Equal(
            [new TimeOnly(14, 0), new TimeOnly(18, 0), new TimeOnly(19, 0)],
            alternatives.Select(alternative => alternative.StartTime));
    }

    [Fact]
    public void ASlotThatMakesThisOrTheNextActivitysTripTooLong_IsNotOffered()
    {
        // Kayaking's place is 40 km from Museum's: after Museum its own trip is too long, before Museum Museum's is.
        var museumPlace = North("Museum place", 0);
        var kayakingPlace = North("Kayaking place", 40);
        var plan = Snapshot(
            [Date, OtherDate],
            [Museum, Kayaking],
            Entry(0, Museum, Date, 10, place: museumPlace),
            Entry(1, Kayaking, Date, 13, place: kayakingPlace) with
            {
                Travel = new TravelLeg("Museum place", 40m, OverLimit: true)
            });

        var alternatives = Find(plan, 1, [Day(Date), Day(OtherDate)]);

        Assert.Equal(
            [(OtherDate, new TimeOnly(6, 0)), (OtherDate, new TimeOnly(7, 0)), (OtherDate, new TimeOnly(8, 0))],
            alternatives.Select(alternative => (alternative.Date, alternative.StartTime)));
    }

    [Fact]
    public void ASlotThatEndsAnOverlap_IsOffered()
    {
        // Kayaking 10:00 to 12:00 and Museum 11:00 to 13:00 overlap. 09:00 to 11:00 only touches Museum.
        var plan = Snapshot(
            [Date],
            [Kayaking, Museum],
            Entry(0, Kayaking, Date, 10),
            Entry(1, Museum, Date, 11));

        var alternatives = Find(plan, 0, [Day(Date)]);

        Assert.Equal(new TimeOnly(9, 0), alternatives[0].StartTime);
    }

    [Fact]
    public void TheSlotLastsTheActivitysOwnDuration_AndAnIndoorActivityHasNoWeather()
    {
        // Museum (1.5 h, indoor) overlaps Kayaking at 10:00.
        var plan = Snapshot(
            [Date],
            [Kayaking, Museum],
            Entry(0, Kayaking, Date, 10),
            Entry(1, Museum, Date, 10) with { EndTime = new TimeOnly(11, 30) });

        var alternatives = Find(plan, 1, [Day(Date)]);

        Assert.Equal((new TimeOnly(8, 0), new TimeOnly(9, 30)), (alternatives[0].StartTime, alternatives[0].EndTime));
        Assert.Equal(new WeatherSnapshot(null, null, null, IsIndoor: true), alternatives[0].Weather);
    }

    [Fact]
    public void NoSlotEndsAfterTheLastPlanningHour()
    {
        // Only 20:00 and 21:00 are calm: 20:00 to 22:00 fits, 21:00 would end at 23:00.
        var day = Day(Date, [.. Enumerable.Range(6, 16).Select(hour => Hour(hour, wind: hour >= 20 ? 3m : 9m))]);
        var plan = Snapshot([Date], [Kayaking], Entry(0, Kayaking, Date, 10));

        var alternatives = Find(plan, 0, [day]);

        Assert.Equal([new TimeOnly(20, 0)], alternatives.Select(alternative => alternative.StartTime));
    }

    [Fact]
    public void AnEntryWithoutProblems_OrThatHasStarted_OrWithoutItsActivity_GetsNone()
    {
        var calm = Snapshot([Date], [Kayaking], Entry(0, Kayaking, Date, 10));
        var windy = Day(Date, [.. Enumerable.Range(6, 16).Select(hour => Hour(hour, wind: hour is 10 or 11 ? 9m : 3m))]);
        var withoutActivity = calm with { Activities = [Museum] };
        var afterStart = new DateTimeOffset(2026, 11, 21, 10, 30, 0, TimeSpan.FromHours(2));

        Assert.Empty(Find(calm, 0, [Day(Date)]));
        Assert.Empty(Find(calm, 0, [windy], afterStart));
        Assert.Empty(Find(withoutActivity, 0, [windy]));
    }

    [Fact]
    public void Fits_AcceptsAnyValidSlot_AndRefusesEveryInvalidOne()
    {
        var day = Day(Date, [.. Enumerable.Range(6, 16).Select(hour => Hour(hour, wind: hour is >= 10 and < 14 ? 9m : 3m))]);
        var plan = Snapshot([Date], [Kayaking], Entry(0, Kayaking, Date, 10));
        var current = PlanCheckRules.Check(plan, [day], Now);

        bool Fits(DateOnly date, int hour, int minute = 0) =>
            PlanAlternativeRules.Fits(plan, 0, date, new TimeOnly(hour, minute), [day], current, Now);

        Assert.True(Fits(Date, 14));
        Assert.False(Fits(Date, 12));
        Assert.False(Fits(Date, 10));
        Assert.False(Fits(Date, 21));
        Assert.False(Fits(Date, 14, 30));
        Assert.False(Fits(OtherDate, 8));
    }

    private static IReadOnlyList<PlanAlternative> Find(
        PlanSnapshot plan,
        int index,
        IReadOnlyList<PlanningDay> days,
        DateTimeOffset? now = null)
    {
        var at = now ?? Now;
        return PlanAlternativeRules.Find(plan, index, days, PlanCheckRules.Check(plan, days, at), at);
    }
}
