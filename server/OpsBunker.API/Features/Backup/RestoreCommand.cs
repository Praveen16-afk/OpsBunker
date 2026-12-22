using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using OpsBunker.API.Data;
using OpsBunker.API.Features.Entries;
using OpsBunker.API.Features.Evidence;
using OpsBunker.API.Features.Export;
using OpsBunker.API.Features.Projects;
using OpsBunker.API.Features.Tags;

namespace OpsBunker.API.Features.Backup;

internal sealed class RestoreCommand(OpsBunkerDbContext db, IHostEnvironment environment, IServiceProvider services)
{
    internal async Task<int> RunAsync(string[] args, TextReader? terminal, TextWriter output, CancellationToken ct)
    {
        try
        {
            if (args is not ["restore", "--dry-run" or "--apply", var path] || string.IsNullOrWhiteSpace(path))
                throw new RestoreRejected("Usage: restore --dry-run <backup.json> or restore --apply <backup.json>");

            var endpoint = RestoreTarget.CheckEndpoint(db.Database.GetConnectionString()!, environment.EnvironmentName);
            RestoreTarget target;
            await using (var read = await db.Database.BeginTransactionAsync(ct))
            {
                target = await RestoreTarget.VerifyAsync(db, endpoint, false, ct);
                await read.RollbackAsync(ct);
            }
            var data = await BackupReader.ReadAsync(path, services, ct);
            await output.WriteLineAsync($"Verified {target.Database} on 127.0.0.1:{target.Port}, one local owner.");
            await output.WriteLineAsync($"Valid full v{data.SchemaVersion} backup from {data.ExportedAt:O}. " +
                $"{data.Projects.Count} projects, {data.WorkEntries.Count} entries, {data.Tags.Count} tags, " +
                $"{data.WorkEntryTags.Count} links, {data.EvidenceReferences.Count} evidence references.");
            await output.WriteLineAsync("Records will belong to this owner. Account, time zone and browser theme stay unchanged.");
            if (args[1] == "--dry-run")
            {
                await output.WriteLineAsync(target.Occupied
                    ? "Dry run only. Target contains records. Applying here is blocked."
                    : "Dry run only. Target is empty. No records written.");
                return 0;
            }
            if (target.Occupied) throw new RestoreRejected("Destination contains records. Use an empty initialized target.");
            if (terminal is null) throw new RestoreRejected("Confirmation requires an interactive terminal.");
            var confirmation = $"RESTORE {target.Database}";
            await output.WriteLineAsync($"Type {confirmation} to insert these records, or press Enter to cancel.");
            if (await terminal.ReadLineAsync(ct) != confirmation)
                throw new RestoreRejected("Restore cancelled. No records written.");

            await using var write = await db.Database.BeginTransactionAsync(ct);
            var locked = await RestoreTarget.VerifyAsync(db, endpoint, true, ct);
            if (locked != target) throw new RestoreRejected("Owner or target changed. Restore cancelled.");
            await InsertAsync(data, target.Owner, ct);
            await write.CommitAsync(ct);
            await output.WriteLineAsync("Restore committed. Counts and relationships verified.");
            return 0;
        }
        catch (Exception error)
        {
            // Disposal rolls back any uncommitted transaction. Never echo backup text or driver details.
            var message = error switch
            {
                RestoreRejected rejected => rejected.Message,
                UnsafeExportException => "Backup contains unsafe reference URLs or possible credentials.",
                JsonException => "Invalid backup JSON. Check required fields, unknown or duplicate keys and enum names.",
                IOException or UnauthorizedAccessException => "Unable to read the backup or terminal.",
                PostgresException { SqlState: PostgresErrorCodes.InsufficientPrivilege } =>
                    "Missing restore permissions. See the documented temporary grants.",
                PostgresException { SqlState: PostgresErrorCodes.LockNotAvailable } => "Target busy. Stop concurrent writes and retry.",
                _ => "Restore failed. Check the database, permissions and schema. Verify the target before retrying."
            };
            await output.WriteLineAsync(message);
            return 1;
        }
    }

    private async Task InsertAsync(PrivateExport data, Guid owner, CancellationToken ct)
    {
        db.Projects.AddRange(data.Projects.Select(p => new Project
        {
            Id = p.Id, UserId = owner, Name = p.Name, Description = p.Description,
            OrganizationAlias = p.OrganizationAlias, StartDate = p.StartDate, EndDate = p.EndDate,
            Status = p.Status, CreatedAt = p.CreatedAt, UpdatedAt = p.UpdatedAt
        }));
        var tags = data.Tags.ToDictionary(t => t.Id, t => new Tag
        {
            Id = t.Id, UserId = owner, Name = t.Name, NormalizedName = t.NormalizedName, CreatedAt = t.CreatedAt
        });
        db.Tags.AddRange(tags.Values);
        var byEntry = data.WorkEntryTags.ToLookup(l => l.WorkEntryId, l => tags[l.TagId]);
        foreach (var e in data.WorkEntries)
        {
            var linked = byEntry[e.Id].OrderBy(t => t.NormalizedName, StringComparer.Ordinal).ToArray();
            var entry = new WorkEntry
            {
                Id = e.Id, UserId = owner, ProjectId = e.ProjectId, WorkDate = e.WorkDate, Title = e.Title,
                Description = e.Description, Category = e.Category, MinutesSpent = e.MinutesSpent,
                Outcome = e.Outcome, Impact = e.Impact, Blockers = e.Blockers, Learnings = e.Learnings,
                NextSteps = e.NextSteps, Sensitivity = e.Sensitivity, CreatedAt = e.CreatedAt, UpdatedAt = e.UpdatedAt,
                TagSearchText = string.Join(' ', linked.Select(t => t.Name))
            };
            foreach (var tag in linked)
                entry.EntryTags.Add(new WorkEntryTag { UserId = owner, WorkEntryId = e.Id, TagId = tag.Id, Tag = tag });
            db.WorkEntries.Add(entry);
        }
        db.EvidenceReferences.AddRange(data.EvidenceReferences.Select(r => new EvidenceReference
        {
            Id = r.Id, UserId = owner, WorkEntryId = r.WorkEntryId, Type = r.Type, Label = r.Label, Url = r.Url,
            ExternalReference = r.ExternalReference, Description = r.Description, CreatedAt = r.CreatedAt
        }));
        await db.SaveChangesAsync(ct);

        var entries = await db.WorkEntries.Where(e => e.UserId == owner).Select(e => new { e.Id, e.ProjectId }).ToListAsync(ct);
        var links = await db.WorkEntryTags.Where(l => l.UserId == owner).Select(l => new ExportLink(l.WorkEntryId, l.TagId)).ToListAsync(ct);
        var evidence = await db.EvidenceReferences.Where(r => r.UserId == owner).Select(r => new { r.Id, r.WorkEntryId }).ToListAsync(ct);
        var projects = await db.Projects.Where(p => p.UserId == owner).Select(p => p.Id).ToListAsync(ct);
        var tagIds = await db.Tags.Where(t => t.UserId == owner).Select(t => t.Id).ToListAsync(ct);
        if (!projects.ToHashSet().SetEquals(data.Projects.Select(p => p.Id)) ||
            !tagIds.ToHashSet().SetEquals(tags.Keys) ||
            !entries.ToHashSet().SetEquals(data.WorkEntries.Select(e => new { e.Id, e.ProjectId })) ||
            !links.ToHashSet().SetEquals(data.WorkEntryTags) ||
            !evidence.ToHashSet().SetEquals(data.EvidenceReferences.Select(r => new { r.Id, r.WorkEntryId })))
            throw new RestoreRejected("Restored data did not match the backup. Transaction rolled back.");
    }
}
