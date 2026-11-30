using Microsoft.EntityFrameworkCore;
using SpekLaiku.Api.Data;
using SpekLaiku.Api.Entities;

namespace SpekLaiku.Api.Services;

/// <summary>The recorded service errors of the last 30 days: how many, and the newest 50 of them.</summary>
public sealed record ServiceErrorListing(int Total, IReadOnlyList<ServiceError> Errors);

/// <summary>
/// Reads the Recent errors list of the Service status page (feature 015 spec FR-008): the newest errors first, never one
/// older than 30 days, even before the next recorded error removes it (research section 4).
/// </summary>
public sealed class ServiceErrorListService(ApplicationDbContext db, TimeProvider clock)
{
    public async Task<ServiceErrorListing> ListRecentAsync(CancellationToken cancellationToken)
    {
        var oldestShown = clock.GetUtcNow().UtcDateTime - ServiceErrorRetention.KeptFor;
        var recent = db.ServiceErrors.AsNoTracking().Where(error => error.OccurredAtUtc >= oldestShown);

        var total = await recent.CountAsync(cancellationToken);
        var errors = await recent
            .OrderByDescending(error => error.OccurredAtUtc)
            .ThenByDescending(error => error.Id)
            .Take(ServiceErrorRetention.Shown)
            .ToListAsync(cancellationToken);

        return new ServiceErrorListing(total, errors);
    }
}
