using Microsoft.Extensions.Options;

namespace SpekLaiku.Api.Services;

/// <summary>
/// Checks one saved plan against the latest forecast (feature 012 spec FR-001, FR-002, FR-004, FR-012, FR-014;
/// research sections 3, 8 and 9). The owner check comes first, so a refused request never reaches the weather
/// service. Everything the check needs comes from the saved plan. The plan is read with <c>AsNoTracking</c> and
/// never saved, so a check cannot change it. A plan whose activities have all started is not checked, and the
/// weather service is not asked. Otherwise the forecast comes through the shared cache, at most 30 minutes old.
/// A weather service failure is not caught here: it reaches <c>ApiExceptionHandler</c>, which answers 503. Feature
/// 013 adds the plan's version, the alternatives of each entry with problems, and the empty answer for a plan
/// without scheduled activities.
/// </summary>
public sealed class PlanCheckService(
    SavedPlanService savedPlanService,
    WeatherForecastService weatherForecastService,
    ForecastPeriod forecastPeriod,
    IOptions<ForecastOptions> options)
{
    public async Task<PlanCheckResult> CheckAsync(string ownerId, Guid id, CancellationToken cancellationToken)
    {
        var lookup = await savedPlanService.GetAsync(ownerId, id, cancellationToken);
        if (!lookup.Found)
        {
            return lookup.IsForbidden ? PlanCheckResult.Forbidden : PlanCheckResult.NotFound;
        }

        var plan = lookup.Plan;
        var snapshot = plan.Snapshot;
        var now = forecastPeriod.GetNow();

        // No scheduled activity, for example after the last one was removed: nothing is checked and the weather
        // service is not asked (feature 013 research section 10).
        if (snapshot.Schedule.Scheduled.Count == 0)
        {
            return PlanCheckResult.Of(new PlanCheck(
                plan.SavedAtUtc, AllPast: false, ForecastUpdatedAt: null, [], plan.Version, Empty: true));
        }

        // Every activity has started: nothing is checked and the weather service is not asked (spec FR-006, SC-005).
        if (snapshot.Schedule.Scheduled.All(entry => PlanCheckRules.HasStarted(entry, now)))
        {
            return PlanCheckResult.Of(new PlanCheck(
                plan.SavedAtUtc,
                AllPast: true,
                ForecastUpdatedAt: null,
                PlanCheckRules.Check(snapshot, [], now),
                plan.Version));
        }

        var received = await weatherForecastService.GetAsync(snapshot.Setup.Location, cancellationToken);
        var days = PlanCheckDays.Build(snapshot, received.Data, now, options.Value);
        var entries = PlanCheckRules.Check(snapshot, days, now);

        // If that leaves no activity to check, the plan is past as a whole: no forecast was used for it.
        var allPast = entries.All(entry => entry.Past);
        return PlanCheckResult.Of(new PlanCheck(
            plan.SavedAtUtc,
            allPast,
            allPast ? null : ForecastPeriod.ToLithuanianMinute(received.ReceivedAt),
            WithAlternatives(snapshot, days, entries, now),
            plan.Version));
    }

    /// <summary>Each entry with problems gets its alternatives (feature 013 spec FR-002, research section 1).</summary>
    private static IReadOnlyList<PlanCheckEntry> WithAlternatives(
        PlanSnapshot snapshot,
        IReadOnlyList<PlanningDay> days,
        IReadOnlyList<PlanCheckEntry> entries,
        DateTimeOffset now) =>
        entries
            .Select((entry, index) => entry.Problems.Count == 0
                ? entry
                : entry with { Alternatives = PlanAlternativeRules.Find(snapshot, index, days, entries, now) })
            .ToList();
}
