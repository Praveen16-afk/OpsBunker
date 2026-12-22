using Microsoft.AspNetCore.Identity;
using OpsBunker.API.Features.Settings;

namespace OpsBunker.API.Features.Auth;

public sealed class ApplicationUser : IdentityUser<Guid>
{
    public string DisplayName { get; set; } = "Owner";
    public UserSettings? Settings { get; set; }
    // Source for pre-settings owners. New preferences are stored in UserSettings.
    public string TimeZone { get; set; } = "Asia/Kolkata";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public int OwnerSlot { get; private set; } = 1;
}
