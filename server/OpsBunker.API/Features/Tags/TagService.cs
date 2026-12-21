using Microsoft.EntityFrameworkCore;
using OpsBunker.API.Data;
using OpsBunker.API.Features.Entries;

namespace OpsBunker.API.Features.Tags;

public record TagResponse(Guid Id, string Name, DateTimeOffset CreatedAt);
public record TagPage(IReadOnlyList<TagResponse> Items, int Page, int PageSize, int Total);

public sealed class TagService(OpsBunkerDbContext db)
{
    public async Task<TagPage> ListAsync(Guid owner, PageQuery page, CancellationToken ct)
    {
        var query = db.Tags.AsNoTracking().Where(t => t.UserId == owner);
        var total = await query.CountAsync(ct);
        var items = await query.OrderBy(t => t.NormalizedName).Skip((page.Page - 1) * page.PageSize)
            .Take(page.PageSize).Select(t => new TagResponse(t.Id, t.Name, t.CreatedAt)).ToListAsync(ct);
        return new(items, page.Page, page.PageSize, total);
    }

    // Called inside the entry transaction. Consistent ordering avoids competing inserts
    // acquiring overlapping unique keys in opposite orders.
    internal async Task<List<Tag>> ResolveAsync(Guid owner, string[] names, CancellationToken ct)
    {
        if (names.Length == 0) return [];
        var display = names.Select(Tag.Clean).DistinctBy(Tag.NormalizeName).ToArray();
        var keys = display.Select(Tag.NormalizeName).ToArray();
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO "Tags" ("Id", "UserId", "Name", "NormalizedName", "CreatedAt")
            SELECT gen_random_uuid(), {owner}, label, normalized, CURRENT_TIMESTAMP
            FROM unnest({display}, {keys}) AS tags(label, normalized)
            ORDER BY normalized
            ON CONFLICT ("UserId", "NormalizedName") DO NOTHING
            """, ct);
        return await db.Tags.Where(t => t.UserId == owner && keys.Contains(t.NormalizedName)).ToListAsync(ct);
    }
}
