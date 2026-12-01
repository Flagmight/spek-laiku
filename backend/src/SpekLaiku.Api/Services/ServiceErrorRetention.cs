namespace SpekLaiku.Api.Services;

/// <summary>How many recorded service errors are kept and shown (feature 015 spec FR-008, FR-012).</summary>
public static class ServiceErrorRetention
{
    public const int Days = 30;

    /// <summary>At most this many rows are kept; the oldest beyond it are removed.</summary>
    public const int MaxKept = 500;

    /// <summary>How many of the newest errors the Service status page shows.</summary>
    public const int Shown = 50;

    public static readonly TimeSpan KeptFor = TimeSpan.FromDays(Days);
}
