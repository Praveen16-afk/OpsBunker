using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace OpsBunker.API.Features.Entries;

[ApiController, Authorize, Route("api/entries")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[ProducesResponseType<ProblemDetails>(400)]
[ProducesResponseType<ProblemDetails>(401)]
[ProducesResponseType<ProblemDetails>(403)]
[ProducesResponseType<ProblemDetails>(404)]
public sealed class EntriesController(EntryService entries) : ControllerBase
{
    private Guid Owner => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet, EndpointSummary("Search your work entries and combine filters")]
    [EndpointDescription("q matches all words across title, description, outcome, impact, learnings and tags. Dates are inclusive. Use tag for one exact technology, category and sensitivity for named values and hasEvidence for reference availability. Sort by newest (default), oldest, longest or shortest. Page size is 1–100.")]
    [ProducesResponseType<EntryPage>(200)]
    public async Task<ActionResult<EntryPage>> List([FromQuery] EntryQuery query, CancellationToken ct) =>
        await entries.ListAsync(Owner, query, ct) is { } page ? Ok(page) : NotFound();

    [HttpGet("/api/projects/{id:guid}/entries"), EndpointSummary("List your entries for a project, including archived history")]
    [ProducesResponseType<EntryPage>(200)]
    public async Task<ActionResult<EntryPage>> ForProject(Guid id, [FromQuery] EntryQuery query, CancellationToken ct)
    {
        if (query.ProjectId.HasValue && query.ProjectId != id)
            ModelState.AddModelError(nameof(query.ProjectId), "Project must match the route.");
        if (!ModelState.IsValid) return ValidationProblem(ModelState);
        query.ProjectId = id;
        return await List(query, ct);
    }

    [HttpGet("{id:guid}"), EndpointSummary("Read a work entry with its technology tags")]
    [ProducesResponseType<EntryResponse>(200)]
    public async Task<ActionResult<EntryResponse>> Get(Guid id, CancellationToken ct) =>
        await entries.GetAsync(Owner, id, ct) is { } item ? Ok(item) : NotFound();

    [HttpPost, RequestSizeLimit(1048576), EndpointSummary("Log an entry and create or reuse tags by name")]
    [EndpointDescription("Use YYYY-MM-DD for workDate and 1–1440 integer minutes. Sensitivity defaults to Private. ShareableSanitized does not grant access.")]
    [ProducesResponseType<EntryResponse>(201)]
    [ProducesResponseType<ProblemDetails>(409)]
    public async Task<ActionResult<EntryResponse>> Create(EntryRequest request,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken, CancellationToken ct)
    {
        var item = await entries.SaveAsync(Owner, null, request, ct);
        return item is null ? NotFound() : CreatedAtAction(nameof(Get), new { item.Id }, item);
    }

    [HttpPut("{id:guid}"), RequestSizeLimit(1048576), EndpointSummary("Replace an entry and its tags. Omitted tags clear the links.")]
    [ProducesResponseType<EntryResponse>(200)]
    [ProducesResponseType<ProblemDetails>(409)]
    public async Task<ActionResult<EntryResponse>> Update(Guid id, EntryRequest request,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken, CancellationToken ct)
    {
        if (request.InitialEvidence is not null)
        {
            ModelState.AddModelError(nameof(request.InitialEvidence), "Add references using the evidence endpoint.");
            return ValidationProblem(ModelState);
        }
        return await entries.SaveAsync(Owner, id, request, ct) is { } item ? Ok(item) : NotFound();
    }

    [HttpDelete("{id:guid}"), EndpointSummary("Delete an entry and its links, preserving reusable tags")]
    [ProducesResponseType(204)]
    public async Task<IActionResult> Delete(Guid id,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken, CancellationToken ct) =>
        await entries.DeleteAsync(Owner, id, ct) ? NoContent() : NotFound();
}
