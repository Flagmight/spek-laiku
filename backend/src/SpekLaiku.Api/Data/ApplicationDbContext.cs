using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using SpekLaiku.Api.Entities;

namespace SpekLaiku.Api.Data;

public class ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
    : IdentityDbContext<ApplicationUser>(options)
{
    public DbSet<ActivityCategory> ActivityCategories => Set<ActivityCategory>();
    public DbSet<SavedPlan> SavedPlans => Set<SavedPlan>();
    public DbSet<GeneratedSchedule> GeneratedSchedules => Set<GeneratedSchedule>();
    public DbSet<ServiceError> ServiceErrors => Set<ServiceError>();

    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.ApplyConfiguration(new ActivityCategoryConfiguration());
        builder.ApplyConfiguration(new SavedPlanConfiguration());
        builder.ApplyConfiguration(new GeneratedScheduleConfiguration());
        builder.ApplyConfiguration(new ServiceErrorConfiguration());
        builder.Entity<ApplicationUser>()
            .Property(user => user.AccountStatus)
            .HasConversion<int>()
            .HasDefaultValue(AccountStatus.Active);
        builder.Entity<ApplicationUser>()
            .Property(user => user.Role)
            .HasMaxLength(50);
        builder.Entity<ApplicationUser>()
            .Property(user => user.Email)
            .HasMaxLength(254);
        builder.Entity<ApplicationUser>()
            .Property(user => user.NormalizedEmail)
            .HasMaxLength(254);
        builder.Entity<ApplicationUser>()
            .HasIndex(user => user.NormalizedEmail)
            .IsUnique()
            .HasDatabaseName("EmailIndex");
    }
}
