namespace SpekLaiku.IntegrationTests;

/// <summary>
/// A clock that shows the time a test sets. Only <c>ForecastPeriod</c> uses it; sign-in cookies and
/// Identity keep the real clock, so moving this one never signs anyone out.
/// </summary>
public sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
{
    public DateTimeOffset UtcNow { get; set; } = utcNow;

    public override DateTimeOffset GetUtcNow() => UtcNow;

    // Elapsed times follow UtcNow too, so moving it sets a measured time exactly (feature 015 research section 10).
    public override long GetTimestamp() => UtcNow.UtcTicks;

    public override long TimestampFrequency => TimeSpan.TicksPerSecond;
}
