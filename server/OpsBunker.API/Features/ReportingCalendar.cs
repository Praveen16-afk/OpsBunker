namespace OpsBunker.API.Features;

internal static class ReportingCalendar
{
    internal static DateOnly Monday(DateOnly date) => date.AddDays(-(((int)date.DayOfWeek + 6) % 7));

    internal static DateOnly Today(TimeProvider clock, string? zoneId)
    {
        if (string.IsNullOrWhiteSpace(zoneId) || !TimeZoneInfo.TryFindSystemTimeZoneById(zoneId, out var zone))
            zone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata");
        return DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(clock.GetUtcNow(), zone).DateTime);
    }
}
