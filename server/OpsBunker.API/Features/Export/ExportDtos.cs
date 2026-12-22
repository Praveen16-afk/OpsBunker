using System.ComponentModel.DataAnnotations;
using OpsBunker.API.Features.Entries;
using OpsBunker.API.Features.Projects;

namespace OpsBunker.API.Features.Export;

public sealed class ExportQuery : IValidatableObject
{
    [Required, AllowedValues("json", "md")]
    public string Format { get; init; } = "";
    public DateOnly? From { get; init; }
    public DateOnly? To { get; init; }
    public Guid? ProjectId { get; init; }
    public bool IncludeEvidence { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (From > To || From == DateOnly.MinValue || From == DateOnly.MaxValue ||
            To == DateOnly.MinValue || To == DateOnly.MaxValue)
            yield return new("Choose a valid inclusive date range.", [nameof(From), nameof(To)]);
        if (ProjectId == Guid.Empty) yield return new("Choose a valid project.", [nameof(ProjectId)]);
        if (IncludeEvidence && Format != "md")
            yield return new("Evidence opt-in applies to Markdown only.", [nameof(IncludeEvidence)]);
    }
}

// Stable, explicit export contract. Never serialize EF entities, Identity or configuration.
public sealed record ExportPreferences(string TimeZone, string? Theme, int[]? WorkingDays = null);
public sealed record ExportScope(DateOnly? From, DateOnly? To, Guid? ProjectId)
{
    public bool IsFullBackup => From is null && To is null && ProjectId is null;
}
public sealed record ExportEntry(Guid Id, Guid ProjectId, DateOnly WorkDate, string Title,
    string Description, EntryCategory? Category, int MinutesSpent, string? Outcome, string? Impact,
    string? Blockers, string? Learnings, string? NextSteps, EntrySensitivity Sensitivity,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);
public sealed record ExportTag(Guid Id, string Name, string NormalizedName, DateTimeOffset CreatedAt);
public sealed record ExportLink(Guid WorkEntryId, Guid TagId);
public sealed record ExportEvidence(Guid Id, Guid WorkEntryId, string Type, string Label, string? Url,
    string? ExternalReference, string? Description, DateTimeOffset CreatedAt);

public sealed record PrivateExport(int SchemaVersion, DateTimeOffset ExportedAt, ExportScope Scope,
    ExportPreferences Preferences, IReadOnlyList<ProjectResponse> Projects, IReadOnlyList<ExportEntry> WorkEntries,
    IReadOnlyList<ExportTag> Tags, IReadOnlyList<ExportLink> WorkEntryTags,
    IReadOnlyList<ExportEvidence> EvidenceReferences)
{
    public const int CurrentVersion = 1;
}

public sealed record ProfessionalEntry(Guid Id, Guid ProjectId, string ProjectName, DateOnly WorkDate,
    string Title, int MinutesSpent, string? Outcome, string? Impact, string? Learnings, string[] Tags);
public sealed record ProfessionalEvidence(Guid WorkEntryId, string Label, string? ExternalReference);
public sealed record ExportFile(byte[] Bytes, string ContentType, string FileName);
