using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace OpsBunker.API.Features.Projects;

[ApiController, Authorize]
[Route("api/projects")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[ProducesResponseType<ProblemDetails>(401)]
[ProducesResponseType<ProblemDetails>(403)]
[ProducesResponseType<ProblemDetails>(400)]
public sealed class ProjectsController(ProjectService projects) : ControllerBase
{
    private Guid Owner => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet, EndpointSummary("List your projects, optionally filtering by archived state")]
    public Task<ProjectPage> List([FromQuery] ProjectQuery query, CancellationToken ct) =>
        projects.ListAsync(Owner, query, ct);

    [HttpGet("{id:guid}"), EndpointSummary("Get one of your projects")]
    [ProducesResponseType<ProjectResponse>(200)]
    [ProducesResponseType<ProblemDetails>(404)]
    public async Task<ActionResult<ProjectResponse>> Get(Guid id, CancellationToken ct) =>
        Result(await projects.GetAsync(Owner, id, ct));

    [HttpPost, RequestSizeLimit(32768), EndpointSummary("Create a project with a unique name")]
    [ProducesResponseType<ProjectResponse>(201)]
    [ProducesResponseType<ProblemDetails>(409)]
    public async Task<ActionResult<ProjectResponse>> Create(ProjectRequest request,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken, CancellationToken ct)
    {
        var result = await projects.CreateAsync(Owner, request, ct);
        return CreatedAtAction(nameof(Get), new { result.Id }, result);
    }

    [HttpPut("{id:guid}"), RequestSizeLimit(32768), EndpointSummary("Replace project details, including status")]
    [ProducesResponseType<ProjectResponse>(200)]
    [ProducesResponseType<ProblemDetails>(404)]
    [ProducesResponseType<ProblemDetails>(409)]
    public async Task<ActionResult<ProjectResponse>> Update(Guid id, ProjectRequest request,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken, CancellationToken ct) =>
        Result(await projects.UpdateAsync(Owner, id, request, ct));

    [HttpPatch("{id:guid}/archive"), EndpointSummary("Archive a project without removing its history")]
    [ProducesResponseType<ProjectResponse>(200)]
    [ProducesResponseType<ProblemDetails>(404)]
    public async Task<ActionResult<ProjectResponse>> Archive(Guid id,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken, CancellationToken ct) =>
        Result(await projects.ArchiveAsync(Owner, id, ct));

    [HttpDelete("{id:guid}"), EndpointSummary("Delete an unreferenced project")]
    [ProducesResponseType(204)]
    [ProducesResponseType<ProblemDetails>(404)]
    [ProducesResponseType<ProblemDetails>(409)]
    public async Task<IActionResult> Delete(Guid id,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken, CancellationToken ct) =>
        await projects.DeleteAsync(Owner, id, ct) ? NoContent() : NotFound();

    private ActionResult<ProjectResponse> Result(ProjectResponse? result) =>
        result is null ? NotFound() : Ok(result);
}
