using Microsoft.EntityFrameworkCore;
using OpsBunker.API.Data;
using OpsBunker.API.Features.Projects;
using OpsBunker.API.Features.Tags;

namespace OpsBunker.API.Features.Entries;

public sealed class EntryService(OpsBunkerDbContext db, TagService tags)
{
    private IQueryable<WorkEntry> Owned(Guid owner) => db.WorkEntries.Where(e => e.UserId == owner);
    private IQueryable<Project> ProjectFor(Guid owner, Guid id) =>
        db.Projects.Where(p => p.UserId == owner && p.Id == id);

    public async Task<EntryPage?> ListAsync(Guid owner, EntryQuery filter, CancellationToken ct)
    {
        var query = Owned(owner).AsNoTracking();
        if (filter.ProjectId is Guid project) query = query.Where(e => e.ProjectId == project);
        if (!string.IsNullOrWhiteSpace(filter.Q))
        {
            // Treat input as plain text, including operators and quotes. Match the vector's
            // spelling of C# and C++ so those technologies do not collapse into the token C.
            var terms = filter.Q.Trim().Normalize().Replace("++", "plusplus").Replace("#", "sharp");
            query = query.Where(e => e.SearchVector.Matches(EF.Functions.PlainToTsQuery("simple", terms)));
        }
        if (filter.Category is not null)
        {
            var category = Enum.Parse<EntryCategory>(filter.Category, true);
            query = query.Where(e => e.Category == category);
        }
        if (filter.Sensitivity is not null)
        {
            var sensitivity = Enum.Parse<EntrySensitivity>(filter.Sensitivity, true);
            query = query.Where(e => e.Sensitivity == sensitivity);
        }
        if (filter.HasEvidence is bool hasEvidence)
            query = query.Where(e => db.EvidenceReferences.Any(r =>
                r.UserId == owner && r.WorkEntryId == e.Id) == hasEvidence);
        if (filter.From is DateOnly from) query = query.Where(e => e.WorkDate >= from);
        if (filter.To is DateOnly to) query = query.Where(e => e.WorkDate <= to);
        if (!string.IsNullOrWhiteSpace(filter.Tag))
        {
            var key = Tag.NormalizeName(filter.Tag);
            query = query.Where(e => e.EntryTags.Any(l => l.Tag.NormalizedName == key));
        }
        var total = await query.CountAsync(ct);
        var offset = (filter.Page - 1) * filter.PageSize;
        if (offset >= total)
        {
            // A matching entry already proves project ownership via the composite FK.
            if (total == 0 && filter.ProjectId is Guid id && !await ProjectFor(owner, id).AnyAsync(ct))
                return null;
            return new([], filter.Page, filter.PageSize, total);
        }

        var ordered = filter.Sort switch
        {
            "oldest" => query.OrderBy(e => e.WorkDate).ThenBy(e => e.Id),
            "longest" => query.OrderByDescending(e => e.MinutesSpent)
                .ThenByDescending(e => e.WorkDate).ThenByDescending(e => e.Id),
            "shortest" => query.OrderBy(e => e.MinutesSpent).ThenBy(e => e.WorkDate).ThenBy(e => e.Id),
            _ => query.OrderByDescending(e => e.WorkDate).ThenByDescending(e => e.Id)
        };
        var rows = await Responses(ordered.Skip(offset).Take(filter.PageSize)).ToListAsync(ct);
        return new(rows, filter.Page, filter.PageSize, total);
    }

    // Project only response fields, never the search vector or the duplicated tag text.
    private static IQueryable<EntryResponse> Responses(IQueryable<WorkEntry> rows) =>
        rows.Select(e => new EntryResponse(e.Id, e.ProjectId, e.WorkDate, e.Title, e.Description,
            e.Category, e.MinutesSpent, e.Outcome, e.Impact, e.Blockers, e.Learnings, e.NextSteps,
            e.Sensitivity, e.CreatedAt, e.UpdatedAt,
            e.EntryTags.OrderBy(l => l.Tag.NormalizedName).Select(l => l.Tag.Name).ToArray()));

    public Task<EntryResponse?> GetAsync(Guid owner, Guid id, CancellationToken ct) =>
        Responses(Owned(owner).AsNoTracking().Where(e => e.Id == id)).SingleOrDefaultAsync(ct);

    public async Task<EntryResponse?> SaveAsync(Guid owner, Guid? id, EntryRequest request, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        WorkEntry? entry = null;
        if (id.HasValue)
        {
            entry = await Owned(owner).Include(e => e.EntryTags).ThenInclude(l => l.Tag)
                .SingleOrDefaultAsync(e => e.Id == id.Value, ct);
            if (entry is null) return null;
        }

        var project = await ProjectFor(owner, request.ProjectId).AsNoTracking().SingleOrDefaultAsync(ct);
        if (project is null) return null;
        if (project.Status == ProjectStatus.Archived && entry?.ProjectId != project.Id)
            throw new ArchivedProjectException();

        var now = DateTimeOffset.UtcNow;
        now = now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMicrosecond));
        if (entry is null)
        {
            entry = new WorkEntry
            {
                Id = Guid.NewGuid(), UserId = owner, CreatedAt = now,
                Title = request.Title.Trim(), Description = request.Description.Trim()
            };
            db.WorkEntries.Add(entry);
            if (request.InitialEvidence is { } reference)
                db.EvidenceReferences.Add(reference.Create(owner, entry.Id));
        }
        else
        {
            entry.Title = request.Title.Trim();
            entry.Description = request.Description.Trim();
        }
        entry.ProjectId = request.ProjectId;
        entry.WorkDate = request.WorkDate;
        entry.Category = request.Category;
        entry.MinutesSpent = request.MinutesSpent;
        entry.Outcome = Clean(request.Outcome);
        entry.Impact = Clean(request.Impact);
        entry.Blockers = Clean(request.Blockers);
        entry.Learnings = Clean(request.Learnings);
        entry.NextSteps = Clean(request.NextSteps);
        entry.Sensitivity = request.Sensitivity;
        entry.UpdatedAt = now;

        var selected = await tags.ResolveAsync(owner, request.Tags, ct);
        entry.TagSearchText = string.Join(' ', selected.OrderBy(t => t.NormalizedName, StringComparer.Ordinal)
            .Select(t => t.Name));
        var keep = selected.Select(t => t.Id).ToHashSet();
        entry.EntryTags.RemoveAll(link => !keep.Contains(link.TagId));
        var existing = entry.EntryTags.Select(link => link.TagId).ToHashSet();
        foreach (var tag in selected.Where(t => !existing.Contains(t.Id)))
            entry.EntryTags.Add(new WorkEntryTag { UserId = owner, WorkEntryId = entry.Id, TagId = tag.Id, Tag = tag });

        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return EntryResponse.From(entry);
    }

    public async Task<bool> DeleteAsync(Guid owner, Guid id, CancellationToken ct) =>
        await Owned(owner).Where(e => e.Id == id).ExecuteDeleteAsync(ct) == 1;

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
