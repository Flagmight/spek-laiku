using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SpekLaiku.Api.Data;
using SpekLaiku.Api.Entities;
using SpekLaiku.Api.Services;

namespace SpekLaiku.IntegrationTests;

/// <summary>
/// Rename, Save changes and Delete when another request changed the plan after it was loaded (feature 013 code review).
/// The plan's version makes that save fail; <see cref="SavedPlanSaving"/> applies the change again to the fresh plan, so
/// the last change wins as before feature 013, and only a plan that really was deleted counts as gone. Two contexts
/// stand for the two requests.
/// </summary>
[Collection(PostgreSqlCollection.Name)]
public sealed class SavedPlanSavingTests(PostgreSqlApiFactory factory)
{
    private readonly SavedPlanSeed seed = new(factory);

    [Fact]
    public async Task AChangeToAPlanChangedInBetween_IsAppliedToTheFreshPlan()
    {
        var id = await InsertAsync();
        using var scope = factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var plan = await context.SavedPlans.SingleAsync(saved => saved.Id == id);
        await ChangeElsewhereAsync(id, saved => saved.LocationName = "Changed elsewhere");

        var saved = await SavedPlanSaving.SaveAsync(context, plan, () => plan.Name = "Renamed", CancellationToken.None);

        Assert.True(saved);
        var stored = await ReadAsync(id);
        Assert.Equal("Renamed", stored!.Name);
        Assert.Equal("Changed elsewhere", stored.LocationName);
    }

    [Fact]
    public async Task ADeleteOfAPlanChangedInBetween_StillDeletesIt()
    {
        var id = await InsertAsync();
        using var scope = factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var plan = await context.SavedPlans.SingleAsync(saved => saved.Id == id);
        await ChangeElsewhereAsync(id, saved => saved.Name = "Renamed elsewhere");

        var saved = await SavedPlanSaving.SaveAsync(
            context, plan, () => context.SavedPlans.Remove(plan), CancellationToken.None);

        Assert.True(saved);
        Assert.Null(await ReadAsync(id));
    }

    [Fact]
    public async Task AChangeToAPlanDeletedInBetween_IsGone()
    {
        var id = await InsertAsync();
        using var scope = factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var plan = await context.SavedPlans.SingleAsync(saved => saved.Id == id);
        using (var other = factory.Services.CreateScope())
        {
            await other.ServiceProvider.GetRequiredService<ApplicationDbContext>()
                .SavedPlans.Where(saved => saved.Id == id).ExecuteDeleteAsync();
        }

        var saved = await SavedPlanSaving.SaveAsync(context, plan, () => plan.Name = "Renamed", CancellationToken.None);

        Assert.False(saved);
        Assert.Null(await ReadAsync(id));
    }

    private async Task<Guid> InsertAsync()
    {
        var (user, _) = await factory.CreateSignedInUserAsync();
        return await seed.InsertAsync(user.Id, SavedPlanSeed.NewLocation(), [SavedPlanSeed.PlanDate], [], []);
    }

    // Another request that saves a change to the plan, which gives it a new version.
    private async Task ChangeElsewhereAsync(Guid id, Action<SavedPlan> change)
    {
        using var scope = factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var plan = await context.SavedPlans.SingleAsync(saved => saved.Id == id);
        change(plan);
        await context.SaveChangesAsync();
    }

    private async Task<SavedPlan?> ReadAsync(Guid id)
    {
        using var scope = factory.Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await context.SavedPlans.AsNoTracking().SingleOrDefaultAsync(saved => saved.Id == id);
    }
}
