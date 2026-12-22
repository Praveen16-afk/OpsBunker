using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using OpsBunker.API.Features.Entries;

namespace OpsBunker.API.Features.Evidence;

[ApiController, Authorize, Route("api/entries/{id:guid}/evidence")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[ProducesResponseType<ProblemDetails>(400), ProducesResponseType<ProblemDetails>(401)]
[ProducesResponseType<ProblemDetails>(404)]
public sealed class EvidenceController(EvidenceService evidence) : ControllerBase
{
    private Guid Owner => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet, EndpointSummary("List the owner's evidence references for one work entry")]
    public async Task<ActionResult<EvidencePage>> List(Guid id, [FromQuery] PageQuery page, CancellationToken ct) =>
        await evidence.ListAsync(Owner, id, page, ct) is { } result ? Ok(result) : NotFound();

    [HttpPost, RequestSizeLimit(32768), ProducesResponseType<EvidenceResponse>(201)]
    [EndpointSummary("Record a permitted reference without fetching its URL or uploading a file")]
    public async Task<ActionResult<EvidenceResponse>> Add(Guid id, EvidenceRequest request,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken, CancellationToken ct) =>
        await evidence.AddAsync(Owner, id, request, ct) is { } item
            ? CreatedAtAction(nameof(List), new { id }, item) : NotFound();

    [HttpDelete("{evidenceId:guid}"), ProducesResponseType(204)]
    [EndpointSummary("Remove a reference from its owning entry")]
    public async Task<IActionResult> Remove(Guid id, Guid evidenceId,
        [FromHeader(Name = "X-CSRF-TOKEN"), Required] string csrfToken, CancellationToken ct) =>
        await evidence.DeleteAsync(Owner, id, evidenceId, ct) ? NoContent() : NotFound();
}
