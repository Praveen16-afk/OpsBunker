using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace OpsBunker.API.Features.Reports;

[ApiController, Authorize, Route("api/reports")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[ProducesResponseType<WorkReport>(200)]
[ProducesResponseType<ValidationProblemDetails>(400)]
[ProducesResponseType<ProblemDetails>(401)]
[ProducesResponseType<ProblemDetails>(403)]
public sealed class ReportsController(ReportService reports) : ControllerBase
{
    private Guid Owner => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet("weekly"), EndpointSummary("Review the Monday–Sunday week containing startDate")]
    [EndpointDescription("Optional YYYY-MM-DD. Defaults to the current week in the owner's time zone (Asia/Kolkata by default). Accomplishments are entries with a recorded outcome or impact for review.")]
    public async Task<ActionResult<WorkReport>> Weekly([FromQuery] DateOnly? startDate, CancellationToken ct)
    {
        if (startDate is DateOnly date && (date == DateOnly.MinValue ||
            ReportingCalendar.Monday(date) > DateOnly.MaxValue.AddDays(-6)))
        {
            ModelState.AddModelError(nameof(startDate), "Select a date within a complete reporting week.");
            return ValidationProblem(ModelState);
        }
        return await reports.WeeklyAsync(Owner, startDate, ct);
    }

    [HttpGet("summary"), EndpointSummary("Review an inclusive range of work dates")]
    [EndpointDescription("Both YYYY-MM-DD dates are required. Hours and minutes are the quotient and remainder of totalMinutes. Evidence is counted without returning references.")]
    public async Task<ActionResult<WorkReport>> Summary([FromQuery, Required] DateOnly? from,
        [FromQuery, Required] DateOnly? to, CancellationToken ct)
    {
        if (from is not DateOnly first || to is not DateOnly last || first > last ||
            first == DateOnly.MinValue || last == DateOnly.MaxValue)
        {
            ModelState.AddModelError(nameof(to), "Choose a valid start date and an end date on or after it.");
            return ValidationProblem(ModelState);
        }
        return await reports.SummaryAsync(Owner, first, last, ct);
    }
}
