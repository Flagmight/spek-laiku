using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SpekLaiku.Api.Entities;

namespace SpekLaiku.Api.Data;

public class SavedPlanConfiguration : IEntityTypeConfiguration<SavedPlan>
{
    /// <summary>
    /// The unique index that lets a generated schedule be saved in one plan only; saving and saving changes catch
    /// its violation when two requests race.
    /// </summary>
    public const string GeneratedScheduleIndexName = "IX_SavedPlans_GeneratedScheduleId";

    public void Configure(EntityTypeBuilder<SavedPlan> builder)
    {
        builder.ToTable("SavedPlans");
        builder.HasKey(plan => plan.Id);
        builder.Property(plan => plan.Id).ValueGeneratedNever();

        // Same column type as AspNetUsers.Id; deleting an account deletes its plans (feature 016).
        builder.Property(plan => plan.OwnerId).IsRequired();
        builder.HasOne<ApplicationUser>()
            .WithMany()
            .HasForeignKey(plan => plan.OwnerId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Property(plan => plan.Name).HasColumnType("varchar(80)").IsRequired();
        builder.Property(plan => plan.CreatedAtUtc).IsRequired();
        builder.Property(plan => plan.LocationName).HasColumnType("varchar(200)").IsRequired();
        // Npgsql maps List<DateOnly> to a date[] column.
        builder.Property(plan => plan.Dates).IsRequired();
        builder.Property(plan => plan.Snapshot)
            .HasConversion(PlanSnapshotConversion.Converter, PlanSnapshotConversion.Comparer)
            .HasColumnType("jsonb")
            .IsRequired();

        // Npgsql maps a uint row version to the xmin system column, so no real column is added and the database
        // checks it in the UPDATE's WHERE clause: a change that races another one fails (feature 013 research
        // section 4).
        builder.Property(plan => plan.Version).IsRowVersion();

        builder.HasIndex(plan => new { plan.OwnerId, plan.SavedAtUtc })
            .IsDescending(false, true)
            .HasDatabaseName("IX_SavedPlans_OwnerId_SavedAtUtc");
        builder.HasIndex(plan => plan.GeneratedScheduleId)
            .IsUnique()
            .HasDatabaseName(GeneratedScheduleIndexName);
    }
}
