using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace OpsBunker.API.Features.Dashboard;

[ApiController, Authorize, Route("api/dashboard")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[ProducesResponseType<ProblemDetails>(401)]
[ProducesResponseType<ProblemDetails>(403)]
public sealed class DashboardController(DashboardService dashboard) : ControllerBase
{
    private Guid Owner => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet("overview"), EndpointSummary("Get current calendar totals and all-time workspace statistics")]
    [EndpointDescription("Uses the owner's time zone, default Asia/Kolkata. Weeks run Monday through Sunday. Each entry with one or more references counts once toward evidence coverage. Includes five recent entries, tag uses and logged time per project.")]
    public Task<DashboardOverview> Overview(CancellationToken ct) => dashboard.OverviewAsync(Owner, ct);

    [HttpGet("activity"), EndpointSummary("Get seven days of work activity")]
    [EndpointDescription("Pass weekStart as YYYY-MM-DD. Any day selects its Monday–Sunday week. Defaults to the current week in the owner's time zone.")]
    [ProducesResponseType<WeeklyActivity>(200)]
    [ProducesResponseType<ValidationProblemDetails>(400)]
    public async Task<ActionResult<WeeklyActivity>> Activity([FromQuery] DateOnly? weekStart, CancellationToken ct)
    {
        if (weekStart is DateOnly date && (date == DateOnly.MinValue ||
            ReportingCalendar.Monday(date) > DateOnly.MaxValue.AddDays(-6)))
        {
            ModelState.AddModelError(nameof(weekStart), "Select a finite date within a complete reporting week.");
            return ValidationProblem(ModelState);
        }
        return await dashboard.ActivityAsync(Owner, weekStart, ct);
    }
}
