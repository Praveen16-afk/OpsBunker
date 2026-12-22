using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using OpsBunker.API.Features.Tags;
using OpsBunker.API.Features.Evidence;

namespace OpsBunker.API.Features.Entries;

// Require a single named value. Numeric values and comma-separated combinations are invalid.
internal sealed class SingleNameConverter<T> : JsonConverter<T> where T : struct, Enum
{
    public override T Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.String && reader.GetString() is string name &&
            Enum.TryParse<T>(name, true, out var value) &&
            string.Equals(Enum.GetName(value), name, StringComparison.OrdinalIgnoreCase))
            return value;
        throw new JsonException("Choose one of: " + string.Join(", ", Enum.GetNames<T>()));
    }

    public override void Write(Utf8JsonWriter writer, T value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.ToString());
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record EntryRequest : IValidatableObject
{
    public required Guid ProjectId { get; init; }
    public required DateOnly WorkDate { get; init; }
    [Required] public required string Title { get; init; }
    [Required] public required string Description { get; init; }
    public EntryCategory? Category { get; init; }
    [Range(1, 1440), JsonNumberHandling(JsonNumberHandling.Strict)]
    public required int MinutesSpent { get; init; }
    public string? Outcome { get; init; }
    public string? Impact { get; init; }
    public string? Blockers { get; init; }
    public string? Learnings { get; init; }
    public string? NextSteps { get; init; }
    public EntrySensitivity Sensitivity { get; init; } = EntrySensitivity.Private;
    [Required] public string[] Tags { get; init; } = [];
    public EvidenceRequest? InitialEvidence { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (ProjectId == Guid.Empty) yield return new("Choose a project.", [nameof(ProjectId)]);
        if (WorkDate == DateOnly.MinValue || WorkDate == DateOnly.MaxValue)
            yield return new("Use a finite work date.", [nameof(WorkDate)]);

        var limits = context.GetRequiredService<IOptions<EntryLimits>>().Value;
        (string Name, string? Text, int Limit)[] fields = [
            (nameof(Title), Title, limits.Title), (nameof(Description), Description, limits.Description),
            (nameof(Outcome), Outcome, limits.Outcome), (nameof(Impact), Impact, limits.Impact),
            (nameof(Blockers), Blockers, limits.Blockers), (nameof(Learnings), Learnings, limits.Learnings),
            (nameof(NextSteps), NextSteps, limits.NextSteps)
        ];
        foreach (var (name, text, limit) in fields)
        {
            if (text?.Contains('\0') == true) yield return new("Null characters are invalid.", [name]);
            if (text?.Length > limit) yield return new($"Maximum length is {limit} characters.", [name]);
        }

        if (Tags.Length > limits.TagsPerEntry)
            yield return new($"Supply at most {limits.TagsPerEntry} tags.", [nameof(Tags)]);
        else if (Tags.Any(t => string.IsNullOrWhiteSpace(t) || t.Contains('\0') ||
                 Tag.Clean(t).Length > limits.TagName || Tag.NormalizeName(t).Length > limits.TagName))
            yield return new($"Use nonblank tag names up to {limits.TagName} characters.", [nameof(Tags)]);
    }
}

public class PageQuery
{
    [Range(1, 1000000)] public int Page { get; init; } = 1;
    [Range(1, 100)] public int PageSize { get; init; } = 25;
}

public sealed class EntryQuery : PageQuery, IValidatableObject
{
    [MaxLength(100)] public string? Q { get; init; }
    public DateOnly? From { get; init; }
    public DateOnly? To { get; init; }
    public Guid? ProjectId { get; set; }
    [MaxLength(EntryLimits.MaxTagName)] public string? Tag { get; init; }
    public string? Category { get; init; }
    public string? Sensitivity { get; init; }
    public bool? HasEvidence { get; init; }
    [Required, AllowedValues("newest", "oldest", "longest", "shortest")]
    public string Sort { get; init; } = "newest";

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (From > To || From == DateOnly.MinValue || From == DateOnly.MaxValue ||
            To == DateOnly.MinValue || To == DateOnly.MaxValue)
            yield return new("Use a valid inclusive date range.", [nameof(From), nameof(To)]);
        if (ProjectId == Guid.Empty) yield return new("Choose a project.", [nameof(ProjectId)]);
        if (Tag?.Contains('\0') == true) yield return new("Invalid tag.", [nameof(Tag)]);
        if (Q?.Contains('\0') == true) yield return new("Invalid search query.", [nameof(Q)]);
        if (Category is not null && !Enum.GetNames<EntryCategory>().Contains(Category, StringComparer.OrdinalIgnoreCase))
            yield return new("Choose a supported category.", [nameof(Category)]);
        if (Sensitivity is not null && !Enum.GetNames<EntrySensitivity>().Contains(Sensitivity, StringComparer.OrdinalIgnoreCase))
            yield return new("Choose a supported sensitivity.", [nameof(Sensitivity)]);
    }
}

public record EntryResponse(Guid Id, Guid ProjectId, DateOnly WorkDate, string Title, string Description,
    EntryCategory? Category, int MinutesSpent, string? Outcome, string? Impact, string? Blockers, string? Learnings,
    string? NextSteps, EntrySensitivity Sensitivity, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, string[] Tags)
{
    public static EntryResponse From(WorkEntry e) => new(e.Id, e.ProjectId, e.WorkDate, e.Title, e.Description,
        e.Category, e.MinutesSpent, e.Outcome, e.Impact, e.Blockers, e.Learnings, e.NextSteps, e.Sensitivity,
        e.CreatedAt, e.UpdatedAt, e.EntryTags.OrderBy(l => l.Tag.NormalizedName, StringComparer.Ordinal)
            .Select(l => l.Tag.Name).ToArray());
}

public record EntryPage(IReadOnlyList<EntryResponse> Items, int Page, int PageSize, int Total);
