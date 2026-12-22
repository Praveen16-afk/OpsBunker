using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace OpsBunker.API.Features.Auth;

public sealed class LoginRequest
{
    [Required, EmailAddress, MaxLength(254)]
    public required string Email { get; init; }

    [Required, MaxLength(128), DataType(DataType.Password)]
    public required string Password { get; init; }
}

public record OwnerResponse(Guid Id, string Email, string TimeZone);
public record CsrfResponse(string RequestToken);

[ApiController]
[Route("api/auth")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[EnableRateLimiting("auth")]
public sealed class AuthController(UserManager<ApplicationUser> users,
    SignInManager<ApplicationUser> signIn, IAntiforgery antiforgery) : ControllerBase
{
    [AllowAnonymous, HttpGet("csrf")]
    public CsrfResponse Csrf() => new(antiforgery.GetAndStoreTokens(HttpContext).RequestToken!);

    [AllowAnonymous, HttpPost("login"), EnableRateLimiting("login")]
    [RequestSizeLimit(4096)]
    [ProducesResponseType<OwnerResponse>(200)]
    [ProducesResponseType<ProblemDetails>(401)]
    [ProducesResponseType<ProblemDetails>(400)]
    [ProducesResponseType<ProblemDetails>(429)]
    [ProducesResponseType<ProblemDetails>(503)]
    public async Task<ActionResult<OwnerResponse>> Login(LoginRequest request,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken)
    {
        var owner = await users.FindByEmailAsync(request.Email.Trim());
        if (owner is not null)
        {
            var result = await signIn.PasswordSignInAsync(owner, request.Password,
                isPersistent: false, lockoutOnFailure: true);
            if (result.Succeeded) return new OwnerResponse(owner.Id, owner.Email!, owner.TimeZone);
        }
        else
        {
            // Keep unknown email attempts comparable in cost to failed password checks.
            _ = users.PasswordHasher.HashPassword(new ApplicationUser(), request.Password);
        }
        return Problem(statusCode: 401, title: "Invalid email or password.");
    }

    [HttpGet("me")]
    [ProducesResponseType<OwnerResponse>(200)]
    [ProducesResponseType<ProblemDetails>(401)]
    public async Task<ActionResult<OwnerResponse>> Me()
    {
        var owner = await users.GetUserAsync(User);
        if (owner is null) return Unauthorized();
        return new OwnerResponse(owner.Id, owner.Email!, owner.TimeZone);
    }

    [HttpPost("logout")]
    [ProducesResponseType(204)]
    [ProducesResponseType<ProblemDetails>(401)]
    [ProducesResponseType<ProblemDetails>(400)]
    public async Task<IActionResult> Logout(
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken)
    {
        var owner = await users.GetUserAsync(User);
        await signIn.SignOutAsync();
        if (owner is not null && !(await users.UpdateSecurityStampAsync(owner)).Succeeded)
            return Problem(statusCode: 409, title: "Could not revoke other sessions.");
        return NoContent();
    }
}
