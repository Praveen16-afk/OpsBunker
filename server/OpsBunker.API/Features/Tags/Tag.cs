using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using OpsBunker.API.Features.Auth;
using OpsBunker.API.Features.Entries;

namespace OpsBunker.API.Features.Tags;

public sealed class Tag
{
    public Guid Id { get; init; }
    public Guid UserId { get; init; }
    public required string Name { get; init; }
    public required string NormalizedName { get; init; }
    public DateTimeOffset CreatedAt { get; init; }

    public static string Clean(string name) => string.Join(' ', name.Normalize()
        .Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    public static string NormalizeName(string name) => Clean(name).ToUpperInvariant();
}

public sealed class WorkEntryTag
{
    public Guid UserId { get; init; }
    public Guid WorkEntryId { get; init; }
    public Guid TagId { get; init; }
    public required Tag Tag { get; init; }
}

internal sealed class TagConfiguration : IEntityTypeConfiguration<Tag>
{
    public void Configure(EntityTypeBuilder<Tag> tag)
    {
        tag.HasAlternateKey(t => new { t.UserId, t.Id });
        tag.HasOne<ApplicationUser>().WithMany().HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Restrict);
        tag.HasIndex(t => new { t.UserId, t.NormalizedName }).IsUnique();
        tag.Property(t => t.Name).HasMaxLength(EntryLimits.MaxTagName);
        tag.Property(t => t.NormalizedName).HasMaxLength(EntryLimits.MaxTagName);
        tag.ToTable("Tags", table => table.HasCheckConstraint("CK_Tags_Names",
            "btrim(\"Name\") <> '' AND btrim(\"NormalizedName\") <> ''"));
    }
}

internal sealed class WorkEntryTagConfiguration : IEntityTypeConfiguration<WorkEntryTag>
{
    public void Configure(EntityTypeBuilder<WorkEntryTag> link)
    {
        link.HasKey(l => new { l.UserId, l.WorkEntryId, l.TagId });
        link.HasOne<WorkEntry>().WithMany(e => e.EntryTags).HasForeignKey(l => new { l.UserId, l.WorkEntryId })
            .HasPrincipalKey(e => new { e.UserId, e.Id }).OnDelete(DeleteBehavior.Cascade);
        link.HasOne(l => l.Tag).WithMany().HasForeignKey(l => new { l.UserId, l.TagId })
            .HasPrincipalKey(t => new { t.UserId, t.Id }).OnDelete(DeleteBehavior.Restrict);
        link.HasIndex(l => new { l.UserId, l.TagId, l.WorkEntryId });
    }
}
