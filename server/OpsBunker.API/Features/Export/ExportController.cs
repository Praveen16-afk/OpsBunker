using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace OpsBunker.API.Features.Export;

[ApiController, Authorize, Route("api/export")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class ExportController(ExportService exports) : ControllerBase
{
    [HttpGet, EndpointSummary("Download a private JSON backup or sanitized Markdown work report")]
    [EndpointDescription("Use format=json or format=md, optional inclusive from/to dates and projectId. Markdown includes only ShareableSanitized entries. Set includeEvidence=true only after authorizing their reference labels and identifiers. JSON includes all matching evidence and saved preferences. X-OpsBunker-Theme is a fallback for legacy profiles.")]
    [ProducesResponseType(typeof(FileContentResult), 200, "application/json", "text/markdown")]
    [ProducesResponseType<ValidationProblemDetails>(400)]
    [ProducesResponseType<ProblemDetails>(401)]
    [ProducesResponseType<ProblemDetails>(404)]
    [ProducesResponseType<ProblemDetails>(422)]
    public async Task<IActionResult> Download([FromQuery] ExportQuery query,
        [FromHeader(Name = "X-OpsBunker-Theme")] string? theme, CancellationToken ct)
    {
        // A typo, blank parameter or duplicate must not silently broaden a private download.
        string[] known = ["format", "from", "to", "projectId", "includeEvidence"];
        if (Request.Query.Any(p => !known.Contains(p.Key, StringComparer.OrdinalIgnoreCase)
            || p.Value.Count != 1 || string.IsNullOrWhiteSpace(p.Value[0])))
            ModelState.AddModelError("filters", "Supply each supported filter once, with a non-empty value.");
        if (theme is not (null or "dark" or "light"))
            ModelState.AddModelError("theme", "Choose dark or light.");
        if (!ModelState.IsValid) return ValidationProblem(ModelState);

        var owner = Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
        try
        {
            var result = await exports.CreateAsync(owner, query, theme, ct);
            if (result is null) return NotFound();
            Response.Headers.CacheControl = "private, no-store, no-cache, max-age=0";
            Response.Headers.XContentTypeOptions = "nosniff";
            return File(result.Bytes, result.ContentType, result.FileName);
        }
        catch (UnsafeExportException)
        {
            return Problem(statusCode: 422, title: "Export blocked",
                detail: "Review the selected records for credentials, connection strings or unsafe reference URLs.");
        }
    }
}
