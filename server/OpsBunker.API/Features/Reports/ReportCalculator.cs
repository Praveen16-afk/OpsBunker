using OpsBunker.API.Features.Entries;

namespace OpsBunker.API.Features.Reports;

public sealed record ReportEntry(Guid Id, DateOnly WorkDate, Guid ProjectId, string ProjectName,
    string Title, int MinutesSpent, EntrySensitivity Sensitivity, string? Outcome, string? Impact,
    string? Blockers, string? Learnings, string? NextSteps, int References, string[] Tags);

public static class ReportCalculator
{
    public static WorkReport Calculate(DateOnly from, DateOnly to, IReadOnlyList<ReportEntry> entries)
    {
        // Date and ID provide stable ordering even for several logs on the same day.
        var rows = entries.OrderBy(e => e.WorkDate).ThenBy(e => e.Id).ToArray();
        var minutes = rows.Sum(e => (long)e.MinutesSpent);
        var projects = rows.GroupBy(e => e.ProjectId).Select(group =>
        {
            var time = group.Sum(e => (long)e.MinutesSpent);
            var share = minutes == 0 ? 0m : Math.Round(100m * time / minutes, 2, MidpointRounding.AwayFromZero);
            return new ProjectContribution(group.Key, group.First().ProjectName, time, share,
                group.Select(e => new ContributionTask(e.Id, e.WorkDate, e.Title, e.MinutesSpent)).ToArray());
        }).OrderByDescending(p => p.Minutes).ThenBy(p => p.Name, StringComparer.Ordinal)
            .ThenBy(p => p.ProjectId).ToArray();

        var technology = rows.SelectMany(e => e.Tags.Distinct(StringComparer.Ordinal))
            .GroupBy(name => name, StringComparer.Ordinal)
            .Select(g => new ReportTechnology(g.Key, g.Count()))
            .OrderByDescending(t => t.Uses).ThenBy(t => t.Name, StringComparer.Ordinal).ToArray();

        // Titles alone are tasks. Only include recorded results for the owner to review.
        var results = rows.Where(e => !string.IsNullOrWhiteSpace(e.Outcome) || !string.IsNullOrWhiteSpace(e.Impact))
            .Select(e => new RecordedResult(e.Id, e.WorkDate, e.ProjectName, e.Title, e.Outcome, e.Impact)).ToArray();

        ReportNote[] Notes(Func<ReportEntry, string?> select) => rows
            .Where(e => !string.IsNullOrWhiteSpace(select(e)))
            .Select(e => new ReportNote(e.Id, e.WorkDate, e.ProjectName, select(e)!)).ToArray();

        return new(from, to, minutes, rows.Length, rows.Select(e => e.WorkDate).Distinct().Count(),
            projects, technology, results, Notes(e => e.Blockers), Notes(e => e.Learnings), Notes(e => e.NextSteps),
            rows.Sum(e => (long)e.References), rows.Count(e => e.References > 0),
            rows.Count(e => e.Sensitivity == EntrySensitivity.Private));
    }
}
