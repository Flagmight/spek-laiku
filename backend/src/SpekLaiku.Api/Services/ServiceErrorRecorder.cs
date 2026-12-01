using Microsoft.EntityFrameworkCore;
using SpekLaiku.Api.Clients;
using SpekLaiku.Api.Data;
using SpekLaiku.Api.Entities;

namespace SpekLaiku.Api.Services;

/// <summary>
/// Saves each recorded service failure and keeps the table within 30 days and 500 rows (feature 015 spec FR-009 to
/// FR-012). It writes through its own scope, so a request's own tracked, unsaved changes are never saved with the error
/// (research section 3), and prunes after each insert, which is the only time the table grows (research section 4).
/// Saving the error is a side effect: if it fails, or takes longer than <see cref="TimeLimit"/>, the failure is logged
/// once and the user's request goes on unchanged.
/// </summary>
public sealed class ServiceErrorRecorder(
    IServiceScopeFactory scopes,
    TimeProvider clock,
    ILogger<ServiceErrorRecorder> logger) : IServiceErrorRecorder
{
    /// <summary>
    /// The longest the user's request waits for an error to be saved, so a slow database cannot use up the time the
    /// map data fallback needs, or hold back the user's error answer (feature 015 code review).
    /// </summary>
    public static readonly TimeSpan TimeLimit = TimeSpan.FromSeconds(2);

    public async Task RecordAsync(ExternalServiceException failure, MapDataServerRole? server)
    {
        try
        {
            // The failure already happened, so it is saved even when the user leaves: the limit is the only cut-off.
            using var limit = new CancellationTokenSource(TimeLimit);
            await using var scope = scopes.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var now = clock.GetUtcNow().UtcDateTime;

            db.ServiceErrors.Add(new ServiceError
            {
                OccurredAtUtc = now,
                Service = failure.Service,
                Server = failure.Service == ExternalService.MapData ? server : null,
                Kind = failure.Kind,
                StatusCode = failure.StatusCode
            });

            await db.SaveChangesAsync(limit.Token);
            await ApplyRetentionAsync(db, now, limit.Token);
        }
        catch (Exception exception)
        {
            // Recording must never change the user's answer (spec FR-011). Only the type is logged: the message could
            // hold database details.
            logger.LogWarning("Service error could not be recorded: {ExceptionType}", exception.GetType().Name);
        }
    }

    private static async Task ApplyRetentionAsync(ApplicationDbContext db, DateTime now, CancellationToken limit)
    {
        var oldestKept = now - ServiceErrorRetention.KeptFor;
        await db.ServiceErrors
            .Where(error => error.OccurredAtUtc < oldestKept)
            .ExecuteDeleteAsync(limit);

        var newest = db.ServiceErrors
            .OrderByDescending(error => error.OccurredAtUtc)
            .ThenByDescending(error => error.Id)
            .Take(ServiceErrorRetention.MaxKept)
            .Select(error => error.Id);
        await db.ServiceErrors
            .Where(error => !newest.Contains(error.Id))
            .ExecuteDeleteAsync(limit);
    }
}
