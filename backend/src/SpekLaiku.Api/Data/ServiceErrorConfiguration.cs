using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using SpekLaiku.Api.Entities;

namespace SpekLaiku.Api.Data;

/// <summary>
/// The recorded service errors (feature 015 data-model.md). The enums are stored as their names, so the rows stay
/// readable and do not change meaning if an enum is reordered.
/// </summary>
public class ServiceErrorConfiguration : IEntityTypeConfiguration<ServiceError>
{
    public const string OccurredAtIndexName = "IX_ServiceErrors_OccurredAtUtc";

    public void Configure(EntityTypeBuilder<ServiceError> builder)
    {
        builder.ToTable("ServiceErrors");
        builder.HasKey(error => error.Id);
        builder.Property(error => error.Id).UseIdentityAlwaysColumn();
        builder.Property(error => error.OccurredAtUtc).IsRequired();
        builder.Property(error => error.Service).HasConversion<string>().HasColumnType("varchar(20)").IsRequired();
        builder.Property(error => error.Server).HasConversion<string>().HasColumnType("varchar(10)");
        builder.Property(error => error.Kind).HasConversion<string>().HasColumnType("varchar(20)").IsRequired();

        // Retention and the list both select by time (research section 4).
        builder.HasIndex(error => error.OccurredAtUtc).HasDatabaseName(OccurredAtIndexName);
    }
}
