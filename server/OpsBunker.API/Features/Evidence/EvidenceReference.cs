using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using OpsBunker.API.Features.Entries;

namespace OpsBunker.API.Features.Evidence;

// Reference metadata only. Search tests existence without reading private reference contents.
public sealed class EvidenceReference
{
    public Guid Id { get; init; }
    public Guid UserId { get; init; }
    public Guid WorkEntryId { get; init; }
    public required string Type { get; init; }
    public required string Label { get; init; }
    public string? Url { get; init; }
    public string? ExternalReference { get; init; }
    public string? Description { get; init; }
    public DateTimeOffset CreatedAt { get; init; } = DateTimeOffset.UtcNow;
}

internal sealed class EvidenceReferenceConfiguration : IEntityTypeConfiguration<EvidenceReference>
{
    public void Configure(EntityTypeBuilder<EvidenceReference> reference)
    {
        reference.HasOne<WorkEntry>().WithMany()
            .HasForeignKey(r => new { r.UserId, r.WorkEntryId })
            .HasPrincipalKey(e => new { e.UserId, e.Id })
            .OnDelete(DeleteBehavior.Cascade);
        reference.HasIndex(r => new { r.UserId, r.WorkEntryId });
        reference.Property(r => r.Type).HasMaxLength(40);
        reference.Property(r => r.Label).HasMaxLength(160);
        reference.Property(r => r.Url).HasMaxLength(2048);
        reference.Property(r => r.ExternalReference).HasMaxLength(256);
        reference.Property(r => r.Description).HasMaxLength(2000);
    }
}
