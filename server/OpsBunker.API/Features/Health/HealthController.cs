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
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    [ProducesResponseType<HealthResponse>(200)]
    [ProducesResponseType<ProblemDetails>(503)]
    public async Task<ActionResult<HealthResponse>> Get(CancellationToken cancellationToken)
    {
        if (!await db.Database.CanConnectAsync(cancellationToken))
            return Problem(statusCode: 503, title: "Service unavailable");

        return Ok(new HealthResponse("healthy"));
    }
}
