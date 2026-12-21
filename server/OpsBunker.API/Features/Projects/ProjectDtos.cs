using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace OpsBunker.API.Features.Projects;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class ProjectRequest : IValidatableObject
{
    [Required, MaxLength(120)]
    public required string Name { get; init; }
    [MaxLength(2000)]
    public string? Description { get; init; }
    [MaxLength(120)]
    public string? OrganizationAlias { get; init; }
    public required DateOnly StartDate { get; init; }
    public DateOnly? EndDate { get; init; }
    [JsonConverter(typeof(SingleStatusConverter))]
    public required ProjectStatus Status { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (EndDate < StartDate)
            yield return new("End date must be on or after start date.", [nameof(EndDate)]);
        if (StartDate == DateOnly.MinValue || StartDate == DateOnly.MaxValue ||
            EndDate == DateOnly.MinValue || EndDate == DateOnly.MaxValue)
            yield return new("Use finite calendar dates.", [nameof(StartDate), nameof(EndDate)]);
        if (Name.Contains('\0') || Description?.Contains('\0') == true || OrganizationAlias?.Contains('\0') == true)
            yield return new("Text must not contain null characters.");
    }
}

// The built-in enum reader also combines comma-separated names. A project has exactly one status.
internal sealed class SingleStatusConverter : JsonConverter<ProjectStatus>
{
    public override ProjectStatus Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.String &&
            reader.GetString() is string name &&
            Enum.TryParse<ProjectStatus>(name, true, out var status) &&
            string.Equals(Enum.GetName(status), name, StringComparison.OrdinalIgnoreCase))
            return status;
        throw new JsonException("Choose Planned, Active, OnHold, Completed or Archived.");
    }

    public override void Write(Utf8JsonWriter writer, ProjectStatus value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.ToString());
}

public sealed class ProjectQuery
{
    [Range(1, 1000000)]
    public int Page { get; init; } = 1;
    [Range(1, 100)]
    public int PageSize { get; init; } = 25;
    public bool? Archived { get; init; }
}

public record ProjectResponse(Guid Id, string Name, string? Description, string? OrganizationAlias,
    DateOnly StartDate, DateOnly? EndDate, ProjectStatus Status, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt)
{
    public static ProjectResponse From(Project p) => new(p.Id, p.Name, p.Description, p.OrganizationAlias,
        p.StartDate, p.EndDate, p.Status, p.CreatedAt, p.UpdatedAt);
}

public record ProjectPage(IReadOnlyList<ProjectResponse> Items, int Page, int PageSize, int Total);
