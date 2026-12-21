using Microsoft.AspNetCore.Identity;

namespace OpsBunker.API.Features.Auth;

public sealed class ApplicationUser : IdentityUser<Guid>
{
    public string DisplayName { get; set; } = "Owner";
    public string TimeZone { get; set; } = "Asia/Kolkata";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public int OwnerSlot { get; private set; } = 1;
}
