using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using OpsBunker.API.Features.Entries;
using OpsBunker.API.Features.Export;
using OpsBunker.API.Features.Projects;
using OpsBunker.API.Features.Tags;
using OpsBunker.API.Features.Settings;

namespace OpsBunker.API.Features.Backup;

internal sealed class RestoreRejected(string message) : Exception(message);

internal static class BackupReader
{
    private const int MaxBytes = 32 * 1024 * 1024;

    // IsFullBackup is computed on export. Require the stored flag as well as all three null filters.
    private sealed record StoredScope(DateOnly? From, DateOnly? To, Guid? ProjectId, bool IsFullBackup);

    private sealed class ScopeReader : JsonConverter<ExportScope>
    {
        public override ExportScope Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options)
        {
            var scope = JsonSerializer.Deserialize<StoredScope>(ref reader, options);
            if (scope is not { From: null, To: null, ProjectId: null, IsFullBackup: true })
                throw new RestoreRejected("Only full, unfiltered JSON backups can be restored.");
            return new(null, null, null);
        }

        public override void Write(Utf8JsonWriter writer, ExportScope value, JsonSerializerOptions options) =>
            throw new NotSupportedException();
    }

    private static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        AllowDuplicateProperties = false,
        RespectRequiredConstructorParameters = true,
        RespectNullableAnnotations = true,
        MaxDepth = 12,
        Converters = { new ScopeReader(), new SingleStatusConverter(), new ExportSafety.CheckedString() }
    };

    public static async Task<PrivateExport> ReadAsync(string path, IServiceProvider services, CancellationToken ct)
    {
        await using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read,
            bufferSize: 4096, FileOptions.Asynchronous | FileOptions.SequentialScan);
        if (!file.CanSeek || file.Length is <= 0 or > MaxBytes)
            throw new RestoreRejected("Use a nonempty backup file of at most 32 MiB.");
        var bytes = new byte[checked((int)file.Length)];
        await file.ReadExactlyAsync(bytes, ct);
        if (file.Length != bytes.Length) throw new RestoreRejected("The file changed during validation.");
        return Parse(bytes, services);
    }

    internal static PrivateExport Parse(byte[] bytes, IServiceProvider services)
    {
        var data = JsonSerializer.Deserialize<PrivateExport>(bytes, Options) ?? throw new JsonException();
        if (data.SchemaVersion != PrivateExport.CurrentVersion)
            throw new RestoreRejected("Unsupported backup schema version.");
        if (data.Preferences.Theme is not (null or "dark" or "light" or "system") ||
            (data.Preferences.WorkingDays is { } days && !UserSettings.ValidDays(days)) ||
            !TimeZoneInfo.TryFindSystemTimeZoneById(data.Preferences.TimeZone, out _))
            throw new RestoreRejected("Unsupported backup preferences.");
        CheckTime(data.ExportedAt);

        var projects = new HashSet<Guid>();
        var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var p in data.Projects)
        {
            if (p is null || p.Id == Guid.Empty || !projects.Add(p.Id) || !names.Add(p.Name.Trim()))
                throw new RestoreRejected("Missing or duplicate project ID or name.");
            CheckTime(p.CreatedAt, p.UpdatedAt);
            CheckRequest(new ProjectRequest
            {
                Name = p.Name, Description = p.Description, OrganizationAlias = p.OrganizationAlias,
                StartDate = p.StartDate, EndDate = p.EndDate, Status = p.Status
            }, services);
        }

        var limits = services.GetRequiredService<IOptions<EntryLimits>>().Value;
        var tags = new HashSet<Guid>();
        var normalized = new HashSet<string>(StringComparer.Ordinal);
        foreach (var t in data.Tags)
        {
            if (t is null || t.Id == Guid.Empty || !tags.Add(t.Id) ||
                string.IsNullOrWhiteSpace(t.Name) || t.Name.Length > limits.TagName ||
                t.NormalizedName.Length > limits.TagName || t.Name != Tag.Clean(t.Name) ||
                t.NormalizedName != Tag.NormalizeName(t.Name) || !normalized.Add(t.NormalizedName))
                throw new RestoreRejected("Invalid or duplicate tag.");
            CheckTime(t.CreatedAt);
        }

        var entries = new HashSet<Guid>();
        foreach (var e in data.WorkEntries)
        {
            if (e is null || e.Id == Guid.Empty || !entries.Add(e.Id) || !projects.Contains(e.ProjectId))
                throw new RestoreRejected("Missing or duplicate entry ID or unknown parent project.");
            CheckTime(e.CreatedAt, e.UpdatedAt);
            CheckRequest(new EntryRequest
            {
                ProjectId = e.ProjectId, WorkDate = e.WorkDate, Title = e.Title, Description = e.Description,
                Category = e.Category, MinutesSpent = e.MinutesSpent, Sensitivity = e.Sensitivity,
                Outcome = e.Outcome, Impact = e.Impact, Blockers = e.Blockers, Learnings = e.Learnings,
                NextSteps = e.NextSteps
            }, services);
        }

        var links = new HashSet<ExportLink>();
        var counts = new Dictionary<Guid, int>();
        foreach (var link in data.WorkEntryTags)
        {
            if (link is null || !entries.Contains(link.WorkEntryId) || !tags.Contains(link.TagId) || !links.Add(link))
                throw new RestoreRejected("Invalid or duplicate entry-tag link.");
            var count = counts.GetValueOrDefault(link.WorkEntryId) + 1;
            if (count > limits.TagsPerEntry) throw new RestoreRejected("Too many tags on an entry.");
            counts[link.WorkEntryId] = count;
        }

        var evidence = new HashSet<Guid>();
        foreach (var r in data.EvidenceReferences)
        {
            if (r is null || r.Id == Guid.Empty || !evidence.Add(r.Id) || !entries.Contains(r.WorkEntryId) ||
                string.IsNullOrWhiteSpace(r.Type) || r.Type.Length > 40 || string.IsNullOrWhiteSpace(r.Label) ||
                r.Label.Length > 160 || r.Url?.Length > 2048 || r.Description?.Length > 2000 ||
                r.ExternalReference?.Length > 256)
                throw new RestoreRejected("Invalid, duplicate or orphaned evidence reference.");
            CheckTime(r.CreatedAt);
            ExportSafety.CheckUrl(r.Url);
        }
        return data;
    }

    private static void CheckRequest(object request, IServiceProvider services)
    {
        if (!Validator.TryValidateObject(request, new ValidationContext(request, services, null), null, true))
            throw new RestoreRejected("A project or entry violates the current field limits or date and time rules.");
    }

    private static void CheckTime(DateTimeOffset created, DateTimeOffset? updated = null)
    {
        if (created.Offset != TimeSpan.Zero || created == DateTimeOffset.MinValue || created == DateTimeOffset.MaxValue ||
            updated < created || updated == DateTimeOffset.MaxValue || updated is { Offset.Ticks: not 0 })
            throw new RestoreRejected("Invalid UTC timestamp or update order.");
    }
}
