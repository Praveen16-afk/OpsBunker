using Microsoft.EntityFrameworkCore;
using OpsBunker.API.Data;

namespace OpsBunker.API.Features.Settings;

public sealed class SettingsService(OpsBunkerDbContext db, TimeProvider clock)
{
    public async Task<SettingsResponse?> GetAsync(Guid owner, CancellationToken ct)
    {
        var profile = await db.Users.AsNoTracking().Where(u => u.Id == owner)
            .Select(u => new { u.Id, u.Email, u.CreatedAt, u.DisplayName, u.TimeZone, u.Settings })
            .SingleOrDefaultAsync(ct);
        if (profile is null) return null;
        var prefs = profile.Settings ?? Defaults(profile.Id, profile.TimeZone, profile.CreatedAt);
        return new(profile.Id, profile.Email!, profile.CreatedAt, profile.DisplayName, prefs.Theme,
            prefs.TimeZone, prefs.WorkingDays, prefs.CreatedAt, prefs.UpdatedAt);
    }

    public async Task<SettingsResponse?> UpdateAsync(Guid owner, SettingsRequest input, CancellationToken ct)
    {
        var user = await db.Users.Include(u => u.Settings).SingleOrDefaultAsync(u => u.Id == owner, ct);
        if (user is null) return null;
        var prefs = user.Settings ??= Defaults(user.Id, user.TimeZone, user.CreatedAt);
        if (input.UpdatedAt is { } previous && previous != prefs.UpdatedAt)
            throw new DbUpdateConcurrencyException();

        user.DisplayName = input.DisplayName.Trim();
        prefs.TimeZone = input.TimeZone;
        prefs.Theme = input.Theme;
        prefs.WorkingDays = input.WorkingDays.Order().ToArray();
        var now = clock.GetUtcNow();
        // Match PostgreSQL's precision so the returned version can be reused on the next PUT.
        now = now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMicrosecond));
        prefs.UpdatedAt = now > prefs.UpdatedAt ? now : prefs.UpdatedAt.AddMicroseconds(1);
        await db.SaveChangesAsync(ct);
        return new(user.Id, user.Email!, user.CreatedAt, user.DisplayName, prefs.Theme,
            prefs.TimeZone, prefs.WorkingDays, prefs.CreatedAt, prefs.UpdatedAt);
    }

    private static UserSettings Defaults(Guid owner, string zone, DateTimeOffset created) =>
        new() { UserId = owner, TimeZone = zone, CreatedAt = created, UpdatedAt = created };
}
