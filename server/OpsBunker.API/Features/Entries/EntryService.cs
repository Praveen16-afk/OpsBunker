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
        if (filter.ProjectId is Guid project)
        {
            if (!await ProjectFor(owner, project).AnyAsync(ct)) return null;
            query = query.Where(e => e.ProjectId == project);
        }
        if (filter.From is DateOnly from) query = query.Where(e => e.WorkDate >= from);
        if (filter.To is DateOnly to) query = query.Where(e => e.WorkDate <= to);
        if (!string.IsNullOrWhiteSpace(filter.Tag))
        {
            var key = Tag.NormalizeName(filter.Tag);
            query = query.Where(e => e.EntryTags.Any(l => l.Tag.NormalizedName == key));
        }
        var total = await query.CountAsync(ct);
        var rows = await query.OrderByDescending(e => e.WorkDate).ThenByDescending(e => e.Id)
            .Skip((filter.Page - 1) * filter.PageSize).Take(filter.PageSize)
            .Include(e => e.EntryTags).ThenInclude(l => l.Tag).ToListAsync(ct);
        return new(rows.ConvertAll(EntryResponse.From), filter.Page, filter.PageSize, total);
    }

    public async Task<EntryResponse?> GetAsync(Guid owner, Guid id, CancellationToken ct)
    {
        var entry = await Owned(owner).AsNoTracking().Include(e => e.EntryTags).ThenInclude(l => l.Tag)
            .SingleOrDefaultAsync(e => e.Id == id, ct);
        return entry is null ? null : EntryResponse.From(entry);
    }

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
