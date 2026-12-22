using Microsoft.EntityFrameworkCore;
using OpsBunker.API.Data;
using OpsBunker.API.Features.Entries;

namespace OpsBunker.API.Features.Evidence;

public sealed record EvidencePage(List<EvidenceResponse> Items, int Page, int PageSize, int Total);

public sealed class EvidenceService(OpsBunkerDbContext db)
{
    private Task<bool> OwnsEntry(Guid owner, Guid id, CancellationToken ct) =>
        db.WorkEntries.AnyAsync(e => e.UserId == owner && e.Id == id, ct);

    private IQueryable<EvidenceReference> Owned(Guid owner, Guid id) =>
        db.EvidenceReferences.Where(r => r.UserId == owner && r.WorkEntryId == id);

    public async Task<EvidencePage?> ListAsync(Guid owner, Guid id, PageQuery page, CancellationToken ct)
    {
        var query = Owned(owner, id);
        var total = await query.CountAsync(ct);
        if (total == 0 && !await OwnsEntry(owner, id, ct)) return null;
        var rows = await query.AsNoTracking().OrderByDescending(r => r.CreatedAt).ThenBy(r => r.Id)
            .Skip((page.Page - 1) * page.PageSize).Take(page.PageSize).ToListAsync(ct);
        return new(rows.ConvertAll(EvidenceResponse.From), page.Page, page.PageSize, total);
    }

    public async Task<EvidenceResponse?> AddAsync(Guid owner, Guid id, EvidenceRequest input, CancellationToken ct)
    {
        if (!await OwnsEntry(owner, id, ct)) return null;
        var item = input.Create(owner, id);
        db.EvidenceReferences.Add(item);
        await db.SaveChangesAsync(ct);
        return EvidenceResponse.From(item);
    }

    public async Task<bool> DeleteAsync(Guid owner, Guid id, Guid evidenceId, CancellationToken ct) =>
        await Owned(owner, id).Where(r => r.Id == evidenceId).ExecuteDeleteAsync(ct) == 1;
}
