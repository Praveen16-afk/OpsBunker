using Microsoft.EntityFrameworkCore;
using OpsBunker.API.Data;

namespace OpsBunker.API.Features;

internal sealed record ReportingCalendar(string TimeZone, int[] WorkingDays)
{
    internal static async Task<ReportingCalendar> ForOwnerAsync(OpsBunkerDbContext db, Guid owner, CancellationToken ct)
    {
        var prefs = await db.Users.Where(u => u.Id == owner).Select(u => new
        {
            Zone = u.Settings != null ? u.Settings.TimeZone : u.TimeZone,
            Days = u.Settings != null ? u.Settings.WorkingDays : null
        }).SingleAsync(ct);
        return new(prefs.Zone, prefs.Days ?? [1, 2, 3, 4, 5]);
    }

    internal bool IsWorkingDay(DateOnly date) => WorkingDays.Contains((int)date.DayOfWeek == 0 ? 7 : (int)date.DayOfWeek);

    internal int CountDays(DateOnly first, DateOnly last)
    {
        var length = last.DayNumber - first.DayNumber + 1;
        return length / 7 * WorkingDays.Length + Enumerable.Range(0, length % 7).Count(i => IsWorkingDay(first.AddDays(i)));
    }

    internal static DateOnly Monday(DateOnly date) => date.AddDays(-(((int)date.DayOfWeek + 6) % 7));

    internal static DateOnly Today(TimeProvider clock, string? zoneId)
    {
        if (string.IsNullOrWhiteSpace(zoneId) || !TimeZoneInfo.TryFindSystemTimeZoneById(zoneId, out var zone))
            zone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata");
        return DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(clock.GetUtcNow(), zone).DateTime);
    }
}
