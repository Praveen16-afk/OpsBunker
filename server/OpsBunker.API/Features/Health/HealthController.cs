using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using OpsBunker.API.Data;

namespace OpsBunker.API.Features.Health;

public record HealthResponse(string Status);

[ApiController]
[Microsoft.AspNetCore.Authorization.AllowAnonymous]
[Route("api/health")]
public sealed class HealthController(OpsBunkerDbContext db) : ControllerBase
{
    [HttpGet]
    [HttpGet("ready")]
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    [ProducesResponseType<HealthResponse>(200)]
    [ProducesResponseType<ProblemDetails>(503)]
    public async Task<ActionResult<HealthResponse>> Get(CancellationToken cancellationToken)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(TimeSpan.FromSeconds(4));
        if (!await db.Database.CanConnectAsync(deadline.Token))
            return Problem(statusCode: 503, title: "Service unavailable");

        return Ok(new HealthResponse("healthy"));
    }
}
