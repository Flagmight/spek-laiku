using SpekLaiku.Api.Clients;

namespace SpekLaiku.Api.Services;

/// <summary>
/// The planning days a plan check and an accepted alternative use: one for every plan date the forecast covers,
/// whether or not it has a scheduled activity, so an activity can move to a plan date with nothing scheduled yet
/// (feature 013 research section 3). A date the forecast does not cover has passed, also when midnight passed while
/// the forecast was fetched (feature 012 research section 8); its activities are then past.
/// </summary>
public static class PlanCheckDays
{
    public static IReadOnlyList<PlanningDay> Build(
        PlanSnapshot snapshot,
        HourlyForecast forecast,
        DateTimeOffset now,
        ForecastOptions options)
    {
        var dates = snapshot.Setup.Dates
            .Concat(snapshot.Schedule.Scheduled.Select(entry => entry.Date))
            .Distinct()
            .Where(date => forecast.Days.Any(day => day.Date == date))
            .ToList();
        return PlanningDays.Build(forecast, dates, now, options);
    }
}
