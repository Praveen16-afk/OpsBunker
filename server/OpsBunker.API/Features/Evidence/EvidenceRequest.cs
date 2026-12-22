using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;
using OpsBunker.API.Features.Export;

namespace OpsBunker.API.Features.Evidence;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record EvidenceRequest : IValidatableObject
{
    [Required, AllowedValues("PullRequest", "Commit", "Ticket", "Documentation", "Feedback", "General")]
    public required string Type { get; init; }
    [Required, MaxLength(160)] public required string Label { get; init; }
    [MaxLength(2048)] public string? Url { get; init; }
    [MaxLength(256)] public string? ExternalReference { get; init; }
    [MaxLength(2000)] public string? Description { get; init; }
    [AllowedValues(true)] public required bool Permitted { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (!ExportSafety.IsSafeUrl(Url))
            yield return new("Use a valid HTTPS URL without credentials, query or fragment.", [nameof(Url)]);
        foreach (var text in new[] { Label, Url, ExternalReference, Description })
        {
            if (text is not null && (text.Contains('\0') || ExportSafety.ContainsCredential(text)))
            {
                yield return new("Use only permitted references without secrets.", [nameof(Label)]);
                break;
            }
        }
    }

    internal EvidenceReference Create(Guid owner, Guid entryId) => new()
    {
        Id = Guid.NewGuid(), UserId = owner, WorkEntryId = entryId, Type = Type, Label = Label.Trim(),
        Url = Url, ExternalReference = ExternalReference?.Trim(), Description = Description?.Trim()
    };
}

public sealed record EvidenceResponse(Guid Id, Guid WorkEntryId, string Type, string Label,
    string? Url, string? ExternalReference, string? Description, DateTimeOffset CreatedAt)
{
    public static EvidenceResponse From(EvidenceReference item) => new(item.Id, item.WorkEntryId, item.Type,
        item.Label, item.Url, item.ExternalReference, item.Description, item.CreatedAt);
}
