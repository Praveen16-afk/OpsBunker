using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using OpsBunker.API.Features.Auth;

namespace OpsBunker.API.Features.Settings;

public sealed class UserSettings
{
    public Guid UserId { get; init; }
    public string Theme { get; set; } = "dark";
    public string TimeZone { get; set; } = "Asia/Kolkata";
    // ISO weekdays, Monday = 1 through Sunday = 7.
    public int[] WorkingDays { get; set; } = [1, 2, 3, 4, 5];
    public DateTimeOffset CreatedAt { get; init; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    public static bool ValidDays(int[] days) => days.Length is >= 1 and <= 7 &&
        days.All(d => d is >= 1 and <= 7) && days.Distinct().Count() == days.Length;
}

internal sealed class UserSettingsConfiguration : IEntityTypeConfiguration<UserSettings>
{
    public void Configure(EntityTypeBuilder<UserSettings> settings)
    {
        settings.HasKey(s => s.UserId);
        settings.HasOne<ApplicationUser>().WithOne(u => u.Settings)
            .HasForeignKey<UserSettings>(s => s.UserId);
        settings.Property(s => s.Theme).HasMaxLength(6);
        settings.Property(s => s.TimeZone).HasMaxLength(128);
        settings.Property(s => s.UpdatedAt).IsConcurrencyToken();
        settings.ToTable("UserSettings", table =>
        {
            table.HasCheckConstraint("CK_Settings_Theme", "\"Theme\" IN ('dark','light','system')");
            table.HasCheckConstraint("CK_Settings_Days", """
                cardinality("WorkingDays") BETWEEN 1 AND 7 AND "WorkingDays" <@ ARRAY[1,2,3,4,5,6,7]
                """);
        });
    }
}
