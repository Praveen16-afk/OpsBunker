using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace OpsBunker.API.Features.Settings;

public sealed record SettingsResponse(Guid UserId, string Email, DateTimeOffset AccountCreatedAt,
    string DisplayName, string Theme, string TimeZone, int[] WorkingDays,
    DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class SettingsRequest : IValidatableObject
{
    [Required, MaxLength(80)] public required string DisplayName { get; init; }
    [Required, AllowedValues("dark", "light", "system")] public required string Theme { get; init; }
    [Required, MaxLength(128)] public required string TimeZone { get; init; }
    [Required, MinLength(1), MaxLength(7)] public required int[] WorkingDays { get; init; }
    public DateTimeOffset? UpdatedAt { get; init; }

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (DisplayName.Any(char.IsControl))
            yield return new("Use a single line for the display name.", [nameof(DisplayName)]);
        if (TimeZone != "UTC" && (!TimeZone.Contains('/') || TimeZone.StartsWith('/') ||
            TimeZone.Any(c => !char.IsAsciiLetterOrDigit(c) && c is not ('/' or '_' or '-' or '+')) ||
            !TimeZoneInfo.TryFindSystemTimeZoneById(TimeZone, out var zone) || !zone.HasIanaId))
            yield return new("Select a supported IANA time zone.", [nameof(TimeZone)]);
        if (!UserSettings.ValidDays(WorkingDays))
            yield return new("Select unique days from Monday (1) through Sunday (7).", [nameof(WorkingDays)]);
    }
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class ChangePasswordRequest
{
    [Required, MaxLength(128), DataType(DataType.Password)] public required string CurrentPassword { get; init; }
    [Required, MinLength(6), MaxLength(128), DataType(DataType.Password)] public required string NewPassword { get; init; }
}
