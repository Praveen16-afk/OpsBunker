using Microsoft.EntityFrameworkCore;
using OpsBunker.API.Data;
using OpsBunker.API.Features.Projects;

namespace OpsBunker.API.Features.Dashboard;

public sealed class DashboardService(OpsBunkerDbContext db, TimeProvider clock)
{
    public async Task<DashboardOverview> OverviewAsync(Guid owner, CancellationToken ct)
    {
        var profile = await db.Users.Where(u => u.Id == owner)
            .Select(u => new
            {
                TimeZone = u.Settings != null ? u.Settings.TimeZone : u.TimeZone,
                Active = db.Projects.Count(p => p.UserId == u.Id && p.Status == ProjectStatus.Active)
            }).SingleOrDefaultAsync(ct);
        var today = ReportingCalendar.Today(clock, profile?.TimeZone);
        var monday = ReportingCalendar.Monday(today);
        var nextMonday = monday.AddDays(7);
        var month = new DateOnly(today.Year, today.Month, 1);
        var nextMonth = month.AddMonths(1);
        var entries = db.WorkEntries.AsNoTracking().Where(e => e.UserId == owner);

        // Aggregate in PostgreSQL once per project. EXISTS avoids multiplying time for
        // entries with several references. Only the compact group totals reach the API.
        var groups = entries.GroupBy(e => e.ProjectId).Select(g => new
        {
            ProjectId = g.Key,
            Count = g.Count(),
            Minutes = g.Sum(e => (long)e.MinutesSpent),
            Today = g.Sum(e => e.WorkDate == today ? (long)e.MinutesSpent : 0L),
            Week = g.Sum(e => e.WorkDate >= monday && e.WorkDate < nextMonday ? (long)e.MinutesSpent : 0L),
            Month = g.Sum(e => e.WorkDate >= month && e.WorkDate < nextMonth ? (long)e.MinutesSpent : 0L),
            ThisWeek = g.Count(e => e.WorkDate >= monday && e.WorkDate < nextMonday),
            Evidence = g.Count(e => db.EvidenceReferences.Any(r => r.UserId == owner && r.WorkEntryId == e.Id))
        });
        var rows = await (from g in groups
                          join project in db.Projects.Where(p => p.UserId == owner) on g.ProjectId equals project.Id
                          orderby g.Minutes descending, project.Name, project.Id
                          select new { Stats = g, project.Name }).ToListAsync(ct);
        var total = rows.Sum(r => r.Stats.Count);
        var evidence = rows.Sum(r => r.Stats.Evidence);
        var coverage = total == 0 ? 0m : Math.Round(100m * evidence / total, 2, MidpointRounding.AwayFromZero);

        var recent = await entries.OrderByDescending(e => e.WorkDate).ThenByDescending(e => e.CreatedAt)
            .ThenByDescending(e => e.Id).Take(5)
            .Select(e => new RecentEntry(e.Id, e.ProjectId, e.Title, e.WorkDate, e.MinutesSpent, e.Sensitivity))
            .ToListAsync(ct);

        // The owner-qualified link key guarantees one use per technology per entry.
        var usage = await db.WorkEntryTags.Where(l => l.UserId == owner && l.Tag.UserId == owner)
            .GroupBy(l => new { l.TagId, l.Tag.Name })
            .OrderByDescending(g => g.Count()).ThenBy(g => g.Key.Name)
            .Select(g => new TechnologyUsage(g.Key.Name, g.Count())).ToListAsync(ct);

        return new(today, monday, rows.Sum(r => r.Stats.Today), rows.Sum(r => r.Stats.Week),
            rows.Sum(r => r.Stats.Month), total, rows.Sum(r => r.Stats.ThisWeek), profile?.Active ?? 0,
            evidence, coverage, recent, usage,
            rows.Select(r => new ProjectTime(r.Stats.ProjectId, r.Name, r.Stats.Count, r.Stats.Minutes)).ToArray());
    }

    public async Task<WeeklyActivity> ActivityAsync(Guid owner, DateOnly? selected, CancellationToken ct)
    {
        var calendar = await ReportingCalendar.ForOwnerAsync(db, owner, ct);
        var date = selected ?? ReportingCalendar.Today(clock, calendar.TimeZone);
        var first = ReportingCalendar.Monday(date);
        var last = first.AddDays(6);
        var totals = await db.WorkEntries.Where(e => e.UserId == owner && e.WorkDate >= first && e.WorkDate <= last)
            .GroupBy(e => e.WorkDate)
            .Select(g => new DailyActivity(g.Key, g.Sum(e => (long)e.MinutesSpent), g.Count()))
            .ToDictionaryAsync(row => row.Date, ct);
        var days = Enumerable.Range(0, 7).Select(first.AddDays)
            .Select(day => (totals.GetValueOrDefault(day) ?? new DailyActivity(day, 0, 0)) with
                { IsWorkingDay = calendar.IsWorkingDay(day) }).ToArray();
        return new(first, last, days);
    }
}
