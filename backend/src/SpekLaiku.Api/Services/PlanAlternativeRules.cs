namespace SpekLaiku.Api.Services;

/// <summary>
/// The alternatives of one scheduled activity with problems (feature 013 spec FR-002 to FR-005; research sections 2
/// and 3). Every whole planning hour of the plan's dates is tried: the activity is moved there in a copy of the plan,
/// and the copy is checked with <see cref="PlanCheckRules"/>, the rules of the plan check itself. A slot fits when the
/// moved activity has no problem and no other upcoming activity breaks a rule it did not break before, so an
/// alternative is exactly what the next check accepts.
/// </summary>
public static class PlanAlternativeRules
{
    public const int MaxAlternatives = 3;

    /// <param name="snapshot">The saved plan.</param>
    /// <param name="index">The entry's position in the plan's scheduled list.</param>
    /// <param name="days">The latest planning days of the plan's dates (<see cref="PlanCheckDays"/>).</param>
    /// <param name="current">The plan's check against those days, one entry per scheduled activity.</param>
    /// <param name="now">The current time in Lithuania.</param>
    /// <returns>
    /// Up to <see cref="MaxAlternatives"/>: the entry's own date first, nearest to its start and earlier on a tie,
    /// then the other dates in date order by start time. Empty for an entry that has started, has no problem or has
    /// no activity.
    /// </returns>
    public static IReadOnlyList<PlanAlternative> Find(
        PlanSnapshot snapshot,
        int index,
        IReadOnlyList<PlanningDay> days,
        IReadOnlyList<PlanCheckEntry> current,
        DateTimeOffset now)
    {
        var entry = snapshot.Schedule.Scheduled[index];
        var activity = PlanCheckRules.ActivityOf(entry, snapshot.Activities);
        if (activity is null || current[index].Past || current[index].Problems.Count == 0)
        {
            return [];
        }

        var weatherIndependent = ActivityForecasts.IsWeatherIndependent(activity);
        return days
            .SelectMany(day => day.Hours.Select(hour => (Day: day, hour.Start)))
            .Where(slot => Fits(snapshot, index, slot.Day.Date, slot.Start, days, current, now))
            .OrderBy(slot => slot.Day.Date == entry.Date ? 0 : 1)
            .ThenBy(slot => slot.Day.Date == entry.Date ? Math.Abs(slot.Start.Ticks - entry.StartTime.Ticks) : 0)
            .ThenBy(slot => slot.Day.Date)
            .ThenBy(slot => slot.Start)
            .Take(MaxAlternatives)
            .Select(slot => new PlanAlternative(
                slot.Day.Date,
                slot.Start,
                PlanScheduleChanges.EndOf(slot.Start, activity),
                ScheduledWeather.At(weatherIndependent, slot.Start, slot.Day)))
            .ToList();
    }

    /// <summary>
    /// Whether the entry may move to <paramref name="date"/> at <paramref name="start"/>: a whole planning hour that
    /// has not started, other than its own slot, ending within the day's planning hours, where it breaks no rule and
    /// gives no other upcoming activity a rule it did not break before (spec FR-003, FR-004, FR-009).
    /// </summary>
    public static bool Fits(
        PlanSnapshot snapshot,
        int index,
        DateOnly date,
        TimeOnly start,
        IReadOnlyList<PlanningDay> days,
        IReadOnlyList<PlanCheckEntry> current,
        DateTimeOffset now)
    {
        var entry = snapshot.Schedule.Scheduled[index];
        var activity = PlanCheckRules.ActivityOf(entry, snapshot.Activities);
        var day = days.FirstOrDefault(candidate => candidate.Date == date);
        if (activity is null
            || day is null
            || (date == entry.Date && start == entry.StartTime)
            || !WithinPlanningHours(day, start, activity.DurationHours))
        {
            return false;
        }

        var weather = ScheduledWeather.At(ActivityForecasts.IsWeatherIndependent(activity), start, day);
        var moved = PlanScheduleChanges.Move(snapshot, index, date, start, weather);
        var after = PlanCheckRules.Check(moved, days, now);
        // Two entries of the same activity in one slot would overlap, so either one has a problem.
        var movedEntry = after.First(candidate => IsSlotOf(candidate, date, start, entry.ActivityName));
        if (movedEntry.Past || movedEntry.Problems.Count > 0)
        {
            return false;
        }

        return after
            .Where(other => !ReferenceEquals(other, movedEntry) && !other.Past)
            .All(other => GainsNoRule(other, current));
    }

    /// <summary>
    /// A planning hour of the day starts the slot, and the slot ends by the end of the day's last planning hour. The
    /// end is worked out as a time span, because a time of day would wrap past midnight.
    /// </summary>
    private static bool WithinPlanningHours(PlanningDay day, TimeOnly start, decimal durationHours) =>
        day.Hours.Any(hour => hour.Start == start)
        && start.ToTimeSpan() + TimeSpan.FromHours((double)durationHours) <= day.Hours[^1].End.ToTimeSpan();

    private static bool IsSlotOf(PlanCheckEntry entry, DateOnly date, TimeOnly start, string activityName) =>
        entry.Date == date && entry.StartTime == start && entry.ActivityName == activityName;

    /// <summary>
    /// Every rule the activity breaks after the move, it already broke before (spec FR-004): an overlap can go away
    /// and a trip that was too long may change length, but no new rule is broken. Other activities keep their date
    /// and time, so they are matched by them.
    /// </summary>
    private static bool GainsNoRule(PlanCheckEntry after, IReadOnlyList<PlanCheckEntry> current)
    {
        var before = current.FirstOrDefault(entry => IsSlotOf(entry, after.Date, after.StartTime, after.ActivityName));
        var rulesBefore = before?.Problems.Select(problem => problem.Rule).ToHashSet() ?? [];
        return after.Problems.All(problem => rulesBefore.Contains(problem.Rule));
    }
}
