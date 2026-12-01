using Microsoft.EntityFrameworkCore;
using SpekLaiku.Api.Data;
using SpekLaiku.Api.Entities;

namespace SpekLaiku.Api.Services;

/// <summary>
/// Saving a change to a saved plan when another request may have changed it in between. Since feature 013 every
/// update and delete of a plan carries its version (<c>xmin</c>), so a plan changed after it was loaded refuses the
/// save. Rename, Save changes and Delete (feature 011) are not checked against a version, so they reload the plan and
/// apply the change again, and the last change wins as before. Only a plan that really was deleted counts as gone.
/// Moves and removals do not use this: they must be refused (feature 013 spec FR-010).
/// </summary>
public static class SavedPlanSaving
{
    /// <summary>How often a change is applied before a version clash is left to fail the request.</summary>
    public const int Attempts = 3;

    /// <summary>
    /// Applies <paramref name="change"/> to the tracked <paramref name="plan"/> and saves it, applying it again to the
    /// reloaded plan after a version clash. Returns <c>false</c> when the plan was deleted in between.
    /// </summary>
    public static async Task<bool> SaveAsync(
        ApplicationDbContext context,
        SavedPlan plan,
        Action change,
        CancellationToken cancellationToken)
    {
        for (var attempt = 1; ; attempt++)
        {
            change();
            try
            {
                await context.SaveChangesAsync(cancellationToken);
                return true;
            }
            catch (DbUpdateConcurrencyException)
            {
                var entry = context.Entry(plan);
                await entry.ReloadAsync(cancellationToken);
                if (entry.State == EntityState.Detached)
                {
                    return false;
                }

                if (attempt == Attempts)
                {
                    throw;
                }
            }
        }
    }
}
