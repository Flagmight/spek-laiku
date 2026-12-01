using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using SpekLaiku.Api.Data;
using SpekLaiku.Api.DTOs.Requests;
using SpekLaiku.Api.Entities;

namespace SpekLaiku.Api.Services;

/// <summary>
/// Moving a scheduled entry of a saved plan to an alternative, or removing it from the schedule, by its owner only
/// (feature 013 spec FR-001, FR-008 to FR-010, FR-013; contracts/plan-alternatives-api.md "Server checks"). The owner
/// is checked first, so a refused request never reaches the weather service. The plan's version must still be the one
/// the check returned, and a moved slot is checked again against the saved plan and the latest forecast, so nothing
/// the browser sends is trusted. A weather service failure is not caught here: it reaches <c>ApiExceptionHandler</c>,
/// which answers 503 and records the failure.
/// </summary>
public sealed class PlanScheduleChangeService(
    ApplicationDbContext context,
    WeatherForecastService weatherForecastService,
    ForecastPeriod forecastPeriod,
    IOptions<ForecastOptions> options)
{
    private const string TimeFormat = "HH:mm";

    public async Task<PlanScheduleChangeResult> MoveAsync(
        string ownerId,
        Guid id,
        int entryIndex,
        MovePlanEntryRequest request,
        CancellationToken cancellationToken)
    {
        var (plan, refusal) = await FindOwnedAsync(ownerId, id, cancellationToken);
        if (refusal is not null)
        {
            return refusal;
        }

        var errors = new List<KeyValuePair<string, string>>();
        RequireVersion(request.Version, errors);
        if (request.Date is null)
        {
            errors.Add(new("date", "Enter the date."));
        }

        TimeOnly start = default;
        if (!TimeOnly.TryParseExact(request.StartTime, TimeFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out start))
        {
            errors.Add(new("startTime", "Enter the start time as HH:mm."));
        }

        if (errors.Count > 0)
        {
            return PlanScheduleChangeResult.Invalid(errors);
        }

        var now = forecastPeriod.GetNow();
        if (Unchangeable(plan!, entryIndex, request.Version!.Value, now, PlanScheduleChangeResult.NoLongerFits) is { } unchangeable)
        {
            return unchangeable;
        }

        var snapshot = plan!.Snapshot;
        var date = request.Date!.Value;
        var received = await weatherForecastService.GetAsync(snapshot.Setup.Location, cancellationToken);
        var days = PlanCheckDays.Build(snapshot, received.Data, now, options.Value);
        var current = PlanCheckRules.Check(snapshot, days, now);
        if (!PlanAlternativeRules.Fits(snapshot, entryIndex, date, start, days, current, now))
        {
            return PlanScheduleChangeResult.NoLongerFits;
        }

        var activity = PlanCheckRules.ActivityOf(snapshot.Schedule.Scheduled[entryIndex], snapshot.Activities)!;
        var weather = ScheduledWeather.At(
            ActivityForecasts.IsWeatherIndependent(activity), start, days.First(day => day.Date == date));
        return await SaveAsync(plan, PlanScheduleChanges.Move(snapshot, entryIndex, date, start, weather), cancellationToken);
    }

    /// <summary>
    /// Takes the entry out of the schedule and lists it as removed (spec FR-013). It needs no forecast, so it works
    /// while the weather service is down; the page offers it only for an activity with problems.
    /// </summary>
    public async Task<PlanScheduleChangeResult> RemoveAsync(
        string ownerId,
        Guid id,
        int entryIndex,
        RemovePlanEntryRequest request,
        CancellationToken cancellationToken)
    {
        var (plan, refusal) = await FindOwnedAsync(ownerId, id, cancellationToken);
        if (refusal is not null)
        {
            return refusal;
        }

        var errors = new List<KeyValuePair<string, string>>();
        RequireVersion(request.Version, errors);
        if (errors.Count > 0)
        {
            return PlanScheduleChangeResult.Invalid(errors);
        }

        var now = forecastPeriod.GetNow();
        if (Unchangeable(plan!, entryIndex, request.Version!.Value, now, PlanScheduleChangeResult.Started)
            is { } unchangeable)
        {
            return unchangeable;
        }

        return await SaveAsync(plan!, PlanScheduleChanges.Remove(plan!.Snapshot, entryIndex), cancellationToken);
    }

    /// <summary>The plan, tracked so it can be changed, when it belongs to the caller; otherwise the refusal.</summary>
    private async Task<(SavedPlan? Plan, PlanScheduleChangeResult? Refusal)> FindOwnedAsync(
        string ownerId,
        Guid id,
        CancellationToken cancellationToken)
    {
        var (plan, refusal) = await SavedPlanOwnership.FindOwnedAsync(context, ownerId, id, cancellationToken);
        return refusal is null
            ? (plan, null)
            : (null, refusal.Outcome == SavedPlanChangeOutcome.Forbidden
                ? PlanScheduleChangeResult.Forbidden
                : PlanScheduleChangeResult.NotFound);
    }

    private static void RequireVersion(uint? version, List<KeyValuePair<string, string>> errors)
    {
        if (version is null)
        {
            errors.Add(new("version", "Send the plan's version from its check."));
        }
    }

    /// <summary>
    /// The refusal for a change the plan no longer allows, or <c>null</c>: another version (a change made after the
    /// check), an entry index outside the schedule, or an entry that has started, refused with <paramref name="started"/>:
    /// a move says the alternative no longer fits, a remove that the activity has started (code review).
    /// </summary>
    private static PlanScheduleChangeResult? Unchangeable(
        SavedPlan plan,
        int entryIndex,
        uint version,
        DateTimeOffset now,
        PlanScheduleChangeResult started)
    {
        if (plan.Version != version)
        {
            return PlanScheduleChangeResult.PlanChanged;
        }

        var scheduled = plan.Snapshot.Schedule.Scheduled;
        if (entryIndex < 0 || entryIndex >= scheduled.Count)
        {
            return PlanScheduleChangeResult.Invalid([new("entryIndex", "This plan has no such scheduled activity.")]);
        }

        return PlanCheckRules.HasStarted(scheduled[entryIndex], now) ? started : null;
    }

    /// <summary>
    /// Saves the changed schedule with the time of the change, as Save changes does (feature 011); the time comes from
    /// <see cref="ForecastPeriod"/>, the clock every planning rule uses. It is cut to whole microseconds, as PostgreSQL
    /// stores it, so the plan this answers with has the saved time the next check reads back; otherwise the page would
    /// take the check for a newer plan (code review). Another change saved in between changed the row's version, so
    /// this one is refused rather than overwriting it.
    /// </summary>
    private async Task<PlanScheduleChangeResult> SaveAsync(
        SavedPlan plan,
        PlanSnapshot snapshot,
        CancellationToken cancellationToken)
    {
        var savedAt = forecastPeriod.GetNow().UtcDateTime;
        plan.Snapshot = snapshot;
        plan.SavedAtUtc = savedAt.AddTicks(-(savedAt.Ticks % TimeSpan.TicksPerMicrosecond));
        try
        {
            await context.SaveChangesAsync(cancellationToken);
            return PlanScheduleChangeResult.Changed(plan);
        }
        catch (DbUpdateConcurrencyException)
        {
            return PlanScheduleChangeResult.PlanChanged;
        }
    }
}
