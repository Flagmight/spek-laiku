using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SpekLaiku.Api.Data;
using SpekLaiku.Api.Entities;

namespace SpekLaiku.IntegrationTests;

/// <summary>
/// The recorded service errors a test added (feature 015). The tests of the collection run one at a time, so the rows
/// with an id above the highest one before the test's request are the ones that request recorded.
/// </summary>
internal static class ServiceErrorRows
{
    public static async Task<long> LastIdAsync(PostgreSqlApiFactory factory)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await db.ServiceErrors.MaxAsync(error => (long?)error.Id) ?? 0;
    }

    public static async Task<List<ServiceError>> AddedAfterAsync(PostgreSqlApiFactory factory, long lastId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await db.ServiceErrors.AsNoTracking()
            .Where(error => error.Id > lastId)
            .OrderBy(error => error.Id)
            .ToListAsync();
    }
}
