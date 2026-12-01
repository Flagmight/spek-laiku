using SpekLaiku.Api.Services;

namespace SpekLaiku.UnitTests;

/// <summary>
/// Saved plan snapshots and planning days built by hand, for the tests of the plan check (feature 012) and of the
/// alternatives (feature 013). Every entry lasts two hours unless told otherwise, and every place is at the same
/// point unless one is given, so trips are 0 km.
/// </summary>
internal static class PlanSnapshotBuilder
{
    public const int MaxDistanceKm = 30;

    public static ScheduledActivity Entry(
        int? activityIndex,
        CheckedPlanActivity activity,
        DateOnly date,
        int startHour,
        int hours = 2,
        NearbyPlace? place = null) =>
        new(
            activity.CategoryId,
            activity.Name,
            date,
            new TimeOnly(startHour, 0),
            new TimeOnly(startHour + hours, 0),
            place ?? new NearbyPlace($"{activity.Name} place", 54.9, 23.9, 1.0m, null, "node/1"),
            new WeatherSnapshot(1m, 0m, 1m, IsIndoor: false),
            ActivityIndex: activityIndex);

    public static PlanSnapshot Snapshot(
        IReadOnlyList<DateOnly> dates,
        IReadOnlyList<CheckedPlanActivity> activities,
        params ScheduledActivity[] scheduled) =>
        new(
            new CheckedPlanSetup(new PlaceLocation(1, "Kaunas", "Kaunas County", 54.9, 23.9), [.. dates], MaxDistanceKm),
            activities,
            new PlanSchedule(scheduled, [], new TravelSummary(MaxDistanceKm, 0)));

    public static PlanningHour Hour(
        int start,
        decimal temperature = 10m,
        decimal rain = 0m,
        decimal wind = 3m,
        bool daylight = true) =>
        new(new TimeOnly(start, 0), new TimeOnly(start + 1, 0), temperature, rain, wind, daylight);

    /// <summary>A date with calm hours from 06:00 to 22:00, unless other hours are given.</summary>
    public static PlanningDay Day(DateOnly date, params PlanningHour[] hours) =>
        new(
            date,
            new TimeOnly(7, 30),
            new TimeOnly(16, 30),
            hours.Length > 0 ? hours : [.. Enumerable.Range(6, 16).Select(hour => Hour(hour))]);

    /// <summary>A place <paramref name="km"/> kilometres north of 54.9, 23.9 along a meridian, so distances are exact.</summary>
    public static NearbyPlace North(string name, double km) =>
        new(name, 54.9 + km / (GeoDistance.EarthRadiusKm * Math.PI / 180), 23.9, 1.0m, null, $"node/{name}");
}
