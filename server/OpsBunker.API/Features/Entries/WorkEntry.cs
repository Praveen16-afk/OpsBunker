using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using NpgsqlTypes;
using OpsBunker.API.Features.Auth;
using OpsBunker.API.Features.Projects;
using OpsBunker.API.Features.Tags;

namespace OpsBunker.API.Features.Entries;

[JsonConverter(typeof(SingleNameConverter<EntryCategory>))]
public enum EntryCategory { Development, BugFix, Testing, CodeReview, Research, Documentation, Meeting, Training, Deployment, Other }

[JsonConverter(typeof(SingleNameConverter<EntrySensitivity>))]
public enum EntrySensitivity { Private, ShareableSanitized }

public sealed class WorkEntry
{
    public Guid Id { get; init; }
    public Guid UserId { get; init; }
    public Guid ProjectId { get; set; }
    public DateOnly WorkDate { get; set; }
    public required string Title { get; set; }
    public required string Description { get; set; }
    public EntryCategory? Category { get; set; }
    public int MinutesSpent { get; set; }
    public string? Outcome { get; set; }
    public string? Impact { get; set; }
    public string? Blockers { get; set; }
    public string? Learnings { get; set; }
    public string? NextSteps { get; set; }
    public EntrySensitivity Sensitivity { get; set; } = EntrySensitivity.Private;
    public DateTimeOffset CreatedAt { get; init; }
    public DateTimeOffset UpdatedAt { get; set; }
    public List<WorkEntryTag> EntryTags { get; } = [];
    public string TagSearchText { get; set; } = "";
    public NpgsqlTsVector SearchVector { get; private set; } = null!;
}

internal sealed class WorkEntryConfiguration : IEntityTypeConfiguration<WorkEntry>
{
    public void Configure(EntityTypeBuilder<WorkEntry> entry)
    {
        entry.HasAlternateKey(e => new { e.UserId, e.Id });
        entry.HasOne<ApplicationUser>().WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.Restrict);
        entry.HasOne<Project>().WithMany().HasForeignKey(e => new { e.UserId, e.ProjectId })
            .HasPrincipalKey(p => new { p.UserId, p.Id }).OnDelete(DeleteBehavior.Restrict);
        entry.HasIndex(e => new { e.UserId, e.WorkDate, e.Id }).IsDescending(false, true, true);
        entry.HasIndex(e => new { e.UserId, e.ProjectId, e.WorkDate, e.Id }).IsDescending(false, false, true, true);
        entry.HasIndex(e => new { e.UserId, e.Sensitivity });
        entry.HasIndex(e => new { e.UserId, e.Category, e.WorkDate, e.Id });
        entry.HasIndex(e => new { e.UserId, e.MinutesSpent, e.WorkDate, e.Id });
        // PostgreSQL generated columns cannot join through WorkEntryTags. Keep tag names
        // on the entry in the same transaction that changes its links.
        entry.Property(e => e.TagSearchText).HasDefaultValue("");
        entry.Property(e => e.SearchVector).HasComputedColumnSql("""
            to_tsvector('simple'::regconfig, replace(replace(
              "Title" || ' ' || "Description" || ' ' || coalesce("Outcome",'') || ' ' ||
              coalesce("Impact",'') || ' ' || coalesce("Learnings",'') || ' ' || "TagSearchText",
              '++','plusplus'),'#','sharp'))
            """, stored: true);
        entry.HasIndex(e => e.SearchVector).HasMethod("GIN");
        entry.Property(e => e.Title).HasMaxLength(EntryLimits.MaxTitle);
        entry.Property(e => e.Description).HasMaxLength(EntryLimits.MaxDescription);
        entry.Property(e => e.Outcome).HasMaxLength(EntryLimits.MaxNotes);
        entry.Property(e => e.Impact).HasMaxLength(EntryLimits.MaxNotes);
        entry.Property(e => e.Blockers).HasMaxLength(EntryLimits.MaxNotes);
        entry.Property(e => e.Learnings).HasMaxLength(EntryLimits.MaxNotes);
        entry.Property(e => e.NextSteps).HasMaxLength(EntryLimits.MaxNotes);
        entry.Property(e => e.UpdatedAt).IsConcurrencyToken();
        entry.Property(e => e.Category).HasConversion<string>().HasMaxLength(20);
        entry.Property(e => e.Sensitivity).HasConversion<string>().HasMaxLength(20)
            .HasDefaultValue(EntrySensitivity.Private);
        entry.ToTable("WorkEntries", table =>
        {
            table.HasCheckConstraint("CK_WorkEntries_Minutes", "\"MinutesSpent\" BETWEEN 1 AND 1440");
            table.HasCheckConstraint("CK_WorkEntries_Date", "\"WorkDate\" BETWEEN DATE '0001-01-02' AND DATE '9999-12-30'");
            table.HasCheckConstraint("CK_WorkEntries_Text", "btrim(\"Title\") <> '' AND btrim(\"Description\") <> ''");
            table.HasCheckConstraint("CK_WorkEntries_Category",
                "\"Category\" IN ('Development','BugFix','Testing','CodeReview','Research','Documentation','Meeting','Training','Deployment','Other')");
            table.HasCheckConstraint("CK_WorkEntries_Sensitivity", "\"Sensitivity\" IN ('Private','ShareableSanitized')");
        });
    }
}
