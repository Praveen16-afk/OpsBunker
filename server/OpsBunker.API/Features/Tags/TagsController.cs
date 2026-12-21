using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using OpsBunker.API.Features.Entries;

namespace OpsBunker.API.Features.Tags;

[ApiController, Authorize, Route("api/tags")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class TagsController(TagService tags) : ControllerBase
{
    [HttpGet, EndpointSummary("List your reusable technology tags alphabetically")]
    [ProducesResponseType<TagPage>(200)]
    [ProducesResponseType<ProblemDetails>(400)]
    [ProducesResponseType<ProblemDetails>(401)]
    [ProducesResponseType<ProblemDetails>(403)]
    public Task<TagPage> List([FromQuery] PageQuery query, CancellationToken ct) =>
        tags.ListAsync(Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!), query, ct);
}
