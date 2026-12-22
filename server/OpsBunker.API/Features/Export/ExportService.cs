using System.Data;
using System.Text;
using Microsoft.EntityFrameworkCore;
using OpsBunker.API.Data;
using OpsBunker.API.Features.Entries;
using OpsBunker.API.Features.Projects;

namespace OpsBunker.API.Features.Export;

public sealed class ExportService(OpsBunkerDbContext db, TimeProvider clock)
{
    public async Task<ExportFile?> CreateAsync(Guid owner, ExportQuery query, string? theme, CancellationToken ct)
    {
        // Read all related sets from one snapshot, even if another tab edits an entry.
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, ct);
        var now = clock.GetUtcNow();
        var projects = db.Projects.AsNoTracking().Where(p => p.UserId == owner);
        var entries = db.WorkEntries.AsNoTracking().Where(e => e.UserId == owner);
        if (query.ProjectId is Guid project)
        {
            projects = projects.Where(p => p.Id == project);
            if (!await projects.AnyAsync(ct)) return null;
            entries = entries.Where(e => e.ProjectId == project);
        }
        if (query.From is DateOnly from) entries = entries.Where(e => e.WorkDate >= from);
        if (query.To is DateOnly to) entries = entries.Where(e => e.WorkDate <= to);
        var stamp = now.ToString("yyyyMMdd-HHmmss'Z'", System.Globalization.CultureInfo.InvariantCulture);

        if (query.Format == "md")
        {
            var shareable = entries.Where(e => e.Sensitivity == EntrySensitivity.ShareableSanitized);
            var tasks = await (from entry in shareable
                join p in projects on entry.ProjectId equals p.Id
                select new ProfessionalEntry(entry.Id, entry.ProjectId, p.Name, entry.WorkDate, entry.Title,
                    entry.MinutesSpent, entry.Outcome, entry.Impact, entry.Learnings,
                    entry.EntryTags.Where(l => l.UserId == owner && l.Tag.UserId == owner)
                        .OrderBy(l => l.Tag.NormalizedName).Select(l => l.Tag.Name).ToArray())).ToListAsync(ct);

            List<ProfessionalEvidence> allowed = query.IncludeEvidence
                ? await db.EvidenceReferences.Where(r => r.UserId == owner && shareable.Any(e => e.Id == r.WorkEntryId))
                    .OrderBy(r => r.Id).Select(r => new ProfessionalEvidence(r.WorkEntryId, r.Label, r.ExternalReference))
                    .ToListAsync(ct)
                : [];
            await transaction.CommitAsync(ct);
            var markdown = MarkdownExport.Render(tasks, allowed, query.From, query.To);
            return new(Encoding.UTF8.GetBytes(markdown), "text/markdown; charset=utf-8", $"opsbunker-report-{stamp}.md");
        }

        if (query.Format != "json") throw new ArgumentException("Unknown format.", nameof(query));
        var preferences = await db.Users.Where(u => u.Id == owner).Select(u => new ExportPreferences(
            u.Settings != null ? u.Settings.TimeZone : u.TimeZone, u.Settings != null ? u.Settings.Theme : theme,
            u.Settings != null ? u.Settings.WorkingDays : null)).SingleOrDefaultAsync(ct);
        if (preferences is null) return null;
        var scope = new ExportScope(query.From, query.To, query.ProjectId);
        if (query.From.HasValue || query.To.HasValue)
            projects = projects.Where(p => entries.Any(e => e.ProjectId == p.Id));

        var links = db.WorkEntryTags.Where(l => l.UserId == owner && entries.Any(e => e.Id == l.WorkEntryId));
        var tags = db.Tags.Where(t => t.UserId == owner);
        if (!scope.IsFullBackup) tags = tags.Where(t => links.Any(l => l.TagId == t.Id));

        var backup = new PrivateExport(PrivateExport.CurrentVersion, now, scope, preferences,
            await projects.OrderBy(p => p.Id).Select(p => new ProjectResponse(p.Id, p.Name, p.Description,
                p.OrganizationAlias, p.StartDate, p.EndDate, p.Status, p.CreatedAt, p.UpdatedAt)).ToListAsync(ct),
            await entries.OrderBy(e => e.WorkDate).ThenBy(e => e.Id).Select(e => new ExportEntry(e.Id,
                e.ProjectId, e.WorkDate, e.Title, e.Description, e.Category, e.MinutesSpent, e.Outcome, e.Impact,
                e.Blockers, e.Learnings, e.NextSteps, e.Sensitivity, e.CreatedAt, e.UpdatedAt)).ToListAsync(ct),
            await tags.OrderBy(t => t.Id).Select(t => new ExportTag(t.Id, t.Name, t.NormalizedName, t.CreatedAt)).ToListAsync(ct),
            await links.OrderBy(l => l.WorkEntryId).ThenBy(l => l.TagId)
                .Select(l => new ExportLink(l.WorkEntryId, l.TagId)).ToListAsync(ct),
            await db.EvidenceReferences.Where(r => r.UserId == owner && entries.Any(e => e.Id == r.WorkEntryId))
                .OrderBy(r => r.Id).Select(r => new ExportEvidence(r.Id, r.WorkEntryId, r.Type, r.Label,
                    r.Url, r.ExternalReference, r.Description, r.CreatedAt)).ToListAsync(ct));
        await transaction.CommitAsync(ct);
        var kind = scope.IsFullBackup ? "backup" : "filtered";
        return new(ExportSafety.JsonBytes(backup), "application/json", $"opsbunker-private-{kind}-{stamp}.json");
    }
}
