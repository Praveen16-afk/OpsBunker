using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using OpsBunker.API.Features.Auth;
using OpsBunker.API.Features.Projects;
using OpsBunker.API.Features.Entries;
using OpsBunker.API.Features.Evidence;
using OpsBunker.API.Features.Tags;
using OpsBunker.API.Features.Settings;

namespace OpsBunker.API.Data;

public sealed class OpsBunkerDbContext(DbContextOptions<OpsBunkerDbContext> options)
    : IdentityDbContext<ApplicationUser, IdentityRole<Guid>, Guid>(options), IDataProtectionKeyContext
{
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<UserSettings> UserSettings => Set<UserSettings>();
    public DbSet<WorkEntry> WorkEntries => Set<WorkEntry>();
    public DbSet<Tag> Tags => Set<Tag>();
    public DbSet<WorkEntryTag> WorkEntryTags => Set<WorkEntryTag>();
    public DbSet<EvidenceReference> EvidenceReferences => Set<EvidenceReference>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        base.OnModelCreating(model);
        model.ApplyConfiguration(new ProjectConfiguration());
        model.ApplyConfiguration(new UserSettingsConfiguration());
        model.ApplyConfiguration(new WorkEntryConfiguration());
        model.ApplyConfiguration(new TagConfiguration());
        model.ApplyConfiguration(new WorkEntryTagConfiguration());
        model.ApplyConfiguration(new EvidenceReferenceConfiguration());
        var user = model.Entity<ApplicationUser>();
        user.ToTable("AspNetUsers", table =>
            table.HasCheckConstraint("CK_OwnerSlot", "\"OwnerSlot\" = 1"));
        user.HasIndex(u => u.OwnerSlot).IsUnique();
        user.Property(u => u.Email).IsRequired();
        user.Property(u => u.NormalizedEmail).IsRequired();
        user.HasIndex(u => u.NormalizedEmail).IsUnique();
    }
}
