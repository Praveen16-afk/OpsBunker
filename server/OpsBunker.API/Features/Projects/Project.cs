using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using OpsBunker.API.Features.Auth;

namespace OpsBunker.API.Features.Projects;

[JsonConverter(typeof(ProjectStatusConverter))]
public enum ProjectStatus { Planned, Active, OnHold, Completed, Archived }

public sealed class ProjectStatusConverter : JsonStringEnumConverter<ProjectStatus>
{
    public ProjectStatusConverter() : base(allowIntegerValues: false) { }
}

public sealed class Project
{
    public Guid Id { get; init; }
    public Guid UserId { get; init; }
    public required string Name { get; set; }
    public string? Description { get; set; }
    public string? OrganizationAlias { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly? EndDate { get; set; }
    public ProjectStatus Status { get; set; }
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset UpdatedAt { get; set; }
}

internal sealed class ProjectConfiguration : IEntityTypeConfiguration<Project>
{
    public void Configure(EntityTypeBuilder<Project> project)
    {
        project.HasOne<ApplicationUser>().WithMany().HasForeignKey(p => p.UserId)
            .OnDelete(DeleteBehavior.Restrict);
        // Owner-qualified principal key for the restrictive WorkEntry foreign key.
        project.HasAlternateKey(p => new { p.UserId, p.Id });
        project.HasIndex(p => new { p.UserId, p.Status, p.Id });
        project.Property(p => p.Name).HasMaxLength(120);
        project.Property(p => p.Description).HasMaxLength(2000);
        project.Property(p => p.OrganizationAlias).HasMaxLength(120);
        project.Property(p => p.Status).HasConversion<string>().HasMaxLength(16);
        project.Property<string>("NormalizedName").HasComputedColumnSql(
            "lower(btrim(\"Name\"))", stored: true);
        project.HasIndex(nameof(Project.UserId), "NormalizedName").IsUnique();
        project.ToTable("Projects", table =>
        {
            table.HasCheckConstraint("CK_Projects_Name", "btrim(\"Name\") <> ''");
            table.HasCheckConstraint("CK_Projects_Dates", "\"EndDate\" IS NULL OR \"EndDate\" >= \"StartDate\"");
            table.HasCheckConstraint("CK_Projects_Status",
                "\"Status\" IN ('Planned','Active','OnHold','Completed','Archived')");
        });
    }
}
