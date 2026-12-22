using Microsoft.EntityFrameworkCore;
using OpsBunker.API.Data;

namespace OpsBunker.API.Features.Reports;

public sealed class ReportService(OpsBunkerDbContext db, TimeProvider clock)
{
    public async Task<WorkReport> WeeklyAsync(Guid owner, DateOnly? startDate, CancellationToken ct)
    {
        var calendar = await ReportingCalendar.ForOwnerAsync(db, owner, ct);
        var date = startDate ?? ReportingCalendar.Today(clock, calendar.TimeZone);
        var monday = ReportingCalendar.Monday(date);
        return await BuildAsync(owner, monday, monday.AddDays(6), calendar, ct);
    }

    public async Task<WorkReport> SummaryAsync(Guid owner, DateOnly first, DateOnly last, CancellationToken ct) =>
        await BuildAsync(owner, first, last, await ReportingCalendar.ForOwnerAsync(db, owner, ct), ct);

    private async Task<WorkReport> BuildAsync(Guid owner, DateOnly first, DateOnly last, ReportingCalendar calendar, CancellationToken ct)
    {
        // Keep one row per task. Project the tag collection and reference count independently
        // so multiple references and tags cannot multiply the logged duration.
        var rows = await (
            from entry in db.WorkEntries.AsNoTracking()
            join project in db.Projects on new { entry.UserId, Id = entry.ProjectId }
                equals new { project.UserId, project.Id }
            where entry.UserId == owner && entry.WorkDate >= first && entry.WorkDate <= last
            select new ReportEntry(entry.Id, entry.WorkDate, entry.ProjectId, project.Name, entry.Title,
                entry.MinutesSpent, entry.Sensitivity, entry.Outcome, entry.Impact,
                entry.Blockers, entry.Learnings, entry.NextSteps,
                db.EvidenceReferences.Count(r => r.UserId == owner && r.WorkEntryId == entry.Id),
                entry.EntryTags.Where(l => l.UserId == owner && l.Tag.UserId == owner)
                    .Select(l => l.Tag.Name).ToArray())
            ).ToListAsync(ct);
        return ReportCalculator.Calculate(first, last, rows) with
        {
            ScheduledDays = calendar.CountDays(first, last),
            LoggedScheduledDays = rows.Select(e => e.WorkDate).Distinct().Count(calendar.IsWorkingDay)
        };
    }
}
