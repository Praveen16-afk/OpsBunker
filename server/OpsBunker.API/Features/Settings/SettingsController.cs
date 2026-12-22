using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using OpsBunker.API.Features.Auth;

namespace OpsBunker.API.Features.Settings;

[ApiController, Authorize, Route("api/settings")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[ProducesResponseType<ProblemDetails>(401)]
[ProducesResponseType<ValidationProblemDetails>(400)]
[ProducesResponseType<ProblemDetails>(409)]
public sealed class SettingsController(SettingsService settings, UserManager<ApplicationUser> users,
    SignInManager<ApplicationUser> signIn) : ControllerBase
{
    private Guid Owner => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet, EndpointSummary("Read the signed-in owner's account and workspace preferences")]
    public async Task<ActionResult<SettingsResponse>> Get(CancellationToken ct) =>
        await settings.GetAsync(Owner, ct) is { } value ? Ok(value) : Unauthorized();

    [HttpPut, RequestSizeLimit(4096)]
    [EndpointSummary("Save preferences using an IANA time zone and ISO weekdays (Monday 1 to Sunday 7)")]
    public async Task<ActionResult<SettingsResponse>> Put(SettingsRequest request,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken, CancellationToken ct)
    {
        try
        {
            return await settings.UpdateAsync(Owner, request, ct) is { } value ? Ok(value) : Unauthorized();
        }
        catch (DbUpdateConcurrencyException)
        {
            return Problem(statusCode: 409, title: "Settings changed. Reload and try again.");
        }
    }

    [HttpPost("password"), EnableRateLimiting("password"), RequestSizeLimit(4096)]
    [EndpointSummary("Change the owner's password and revoke other sessions")]
    [ProducesResponseType(204), ProducesResponseType<ProblemDetails>(429)]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken)
    {
        var owner = await users.GetUserAsync(User);
        if (owner is null) return Unauthorized();
        if (request.CurrentPassword == request.NewPassword)
            return Problem(statusCode: 400, title: "Choose a different password.");
        var result = await users.ChangePasswordAsync(owner, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
        {
            if (result.Errors.Any(e => e.Code == nameof(IdentityErrorDescriber.ConcurrencyFailure)))
                return Problem(statusCode: 409, title: "Account changed. Try again.");
            return Problem(statusCode: 400, title: "Check the current password and new password requirements.");
        }
        await signIn.RefreshSignInAsync(owner);
        return NoContent();
    }
}
