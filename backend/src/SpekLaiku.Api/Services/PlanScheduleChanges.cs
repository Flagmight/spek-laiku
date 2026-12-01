namespace SpekLaiku.Api.Services;

/// <summary>
/// The schedule of a saved plan after one of its entries is moved to another time or removed (feature 013 spec
/// FR-008, FR-013; research section 5). Places are kept, because a saved plan holds only the chosen place of each
/// activity; the trips are measured again for the whole schedule. The setup and the activities never change, and
/// the given snapshot is not modified: a new one is returned.
/// </summary>
public static class PlanScheduleChanges
{
    /// <summary>
    /// The entry at <paramref name="index"/> at its new date and start, lasting its activity's duration, with the
    /// given weather. Every other entry keeps its saved weather (clarification).
    /// </summary>
    /// <exception cref="InvalidOperationException">The entry's activity cannot be found, so its duration is unknown.</exception>
    public static PlanSnapshot Move(
        PlanSnapshot snapshot,
        int index,
        DateOnly date,
        TimeOnly start,
        WeatherSnapshot weather)
    {
        var entry = snapshot.Schedule.Scheduled[index];
        var activity = PlanCheckRules.ActivityOf(entry, snapshot.Activities)
            ?? throw new InvalidOperationException("A scheduled entry without its activity cannot be moved.");

        var moved = entry with
        {
            Date = date,
            StartTime = start,
            EndTime = EndOf(start, activity),
            Weather = weather
        };
        var scheduled = snapshot.Schedule.Scheduled.Select((other, position) => position == index ? moved : other);
        return WithScheduled(snapshot, scheduled.ToList(), snapshot.Schedule.Unscheduled);
    }

    /// <summary>
    /// The entry at <paramref name="index"/> taken out of the schedule and listed last among the unscheduled
    /// activities with <see cref="UnscheduledReason.Removed"/>.
    /// </summary>
    public static PlanSnapshot Remove(PlanSnapshot snapshot, int index)
    {
        var entry = snapshot.Schedule.Scheduled[index];
        var scheduled = snapshot.Schedule.Scheduled.Where((_, position) => position != index).ToList();
        List<UnscheduledActivity> unscheduled =
        [
            .. snapshot.Schedule.Unscheduled,
            new UnscheduledActivity(entry.ActivityName, UnscheduledReason.Removed)
        ];
        return WithScheduled(snapshot, scheduled, unscheduled);
    }

    /// <summary>The end of a slot of the activity's own duration (research section 2).</summary>
    internal static TimeOnly EndOf(TimeOnly start, CheckedPlanActivity activity) =>
        start.Add(TimeSpan.FromHours((double)activity.DurationHours));

    private static PlanSnapshot WithScheduled(
        PlanSnapshot snapshot,
        IReadOnlyList<ScheduledActivity> scheduled,
        IReadOnlyList<UnscheduledActivity> unscheduled)
    {
        var (measured, travel) = TravelDistanceRules.Remeasure(scheduled, snapshot.Schedule.Travel.MaxDistanceKm);
        return snapshot with { Schedule = new PlanSchedule(measured, unscheduled, travel) };
    }
}
