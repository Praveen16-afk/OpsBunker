namespace OpsBunker.API.Features.Reports;

public sealed record WorkReport(
    DateOnly From, DateOnly To, long TotalMinutes, int EntryCount, int ActiveDays,
    IReadOnlyList<ProjectContribution> ProjectContributions,
    IReadOnlyList<ReportTechnology> TechnologyUsage,
    IReadOnlyList<RecordedResult> Accomplishments,
    IReadOnlyList<ReportNote> Blockers, IReadOnlyList<ReportNote> Learnings,
    IReadOnlyList<ReportNote> NextSteps, long EvidenceReferenceCount, int EntriesWithEvidence,
    int PrivateEntryCount)
{
    public long Hours => TotalMinutes / 60;
    public int Minutes => (int)(TotalMinutes % 60);
    public int ScheduledDays { get; init; }
    public int LoggedScheduledDays { get; init; }
}

public sealed record ProjectContribution(Guid ProjectId, string Name, long Minutes,
    decimal TimePercentage, IReadOnlyList<ContributionTask> Tasks)
{
    public int EntryCount => Tasks.Count;
}

public sealed record ContributionTask(Guid EntryId, DateOnly WorkDate, string Title, int Minutes);
public sealed record ReportTechnology(string Name, int Uses);
public sealed record RecordedResult(Guid EntryId, DateOnly WorkDate, string ProjectName,
    string Title, string? Outcome, string? Impact);
public sealed record ReportNote(Guid EntryId, DateOnly WorkDate, string ProjectName, string Text);
