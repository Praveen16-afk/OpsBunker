using Microsoft.EntityFrameworkCore;
using Npgsql;
using OpsBunker.API.Data;

namespace OpsBunker.API.Features.Backup;

internal sealed record RestoreTarget(string Database, int Port, Guid Owner, bool Occupied)
{
    internal static NpgsqlConnectionStringBuilder CheckEndpoint(string connection, string environment)
    {
        var target = new NpgsqlConnectionStringBuilder(connection);
        if (target.Host != "127.0.0.1" || target.Username != "opsbunker_app" ||
            target.SearchPath is not null || target.Options is not null || target.Multiplexing ||
            (environment, target.Database, target.Port) is not
                ("Development", "opsbunker_db", 55434 or 5434) and not ("Testing", "opsbunker_test", 55435))
            throw new RestoreRejected("Refusing an unrecognized restore environment, endpoint, database or role.");
        return target;
    }

    // Always verify the open connection, including on the write transaction after consent.
    internal static async Task<RestoreTarget> VerifyAsync(OpsBunkerDbContext db,
        NpgsqlConnectionStringBuilder target, bool writing, CancellationToken ct)
    {
        if (!writing) await db.Database.ExecuteSqlRawAsync("SET TRANSACTION READ ONLY", ct);
        await db.Database.ExecuteSqlRawAsync("SET LOCAL search_path = public", ct);
        var port = target.Port == 5434 ? 5432 : target.Port;
        var verified = await db.Database.SqlQuery<bool>($"""
            SELECT current_database() = {target.Database} AND current_user = 'opsbunker_app'
              AND session_user = current_user AND current_schema() = 'public'
              AND (SELECT NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole FROM pg_roles WHERE rolname=current_user)
              AND inet_server_port() = {port}
              AND ({target.Port} = 5434 OR current_setting('cluster_name') = {target.Database})
              AND to_regclass('public."__EFMigrationsHistory"') IS NOT NULL
              AND (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON c.relnamespace = n.oid
                   WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relname IN
                   ('AspNetUsers','Projects','WorkEntries','Tags','WorkEntryTags','EvidenceReferences')) = 6
              AND EXISTS (SELECT FROM pg_constraint WHERE conrelid = to_regclass('public."AspNetUsers"')
                          AND conname = 'CK_OwnerSlot' AND convalidated)
              AND EXISTS (SELECT FROM pg_attribute WHERE attrelid = to_regclass('public."WorkEntries"')
                          AND attname = 'SearchVector' AND attgenerated = 's')
              AS "Value"
            """).SingleAsync(ct);
        if (!verified) throw new RestoreRejected("OpsBunker server or schema verification failed.");

        if (writing)
        {
            // Refuse concurrent writers. Recheck emptiness only after acquiring all locks.
            await db.Database.ExecuteSqlRawAsync("""
                LOCK TABLE "AspNetUsers", "Projects", "WorkEntries", "Tags", "WorkEntryTags", "EvidenceReferences"
                IN SHARE ROW EXCLUSIVE MODE NOWAIT
                """, ct);
        }
        var owners = await db.Users.Select(u => new { u.Id, u.OwnerSlot }).Take(2).ToListAsync(ct);
        if (owners.Count != 1 || owners[0].OwnerSlot != 1 || owners[0].Id == Guid.Empty)
            throw new RestoreRejected("Initialize exactly one OpsBunker owner before restoring.");
        var occupied = await db.Projects.AnyAsync(ct) || await db.WorkEntries.AnyAsync(ct) ||
            await db.Tags.AnyAsync(ct) || await db.WorkEntryTags.AnyAsync(ct) || await db.EvidenceReferences.AnyAsync(ct);
        return new(target.Database!, target.Port, owners[0].Id, occupied);
    }
}
