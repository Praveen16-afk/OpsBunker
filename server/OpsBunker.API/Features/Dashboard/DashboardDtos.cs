using OpsBunker.API.Features.Entries;

namespace OpsBunker.API.Features.Dashboard;

public sealed record DashboardOverview(
    DateOnly Today, DateOnly WeekStart,
    long TodayMinutes, long WeekMinutes, long MonthMinutes,
    int TotalEntries, int EntriesThisWeek, int ActiveProjects,
    int EntriesWithEvidence, decimal EvidenceCoveragePercentage,
    IReadOnlyList<RecentEntry> RecentEntries,
    IReadOnlyList<TechnologyUsage> TechnologyUsage,
    IReadOnlyList<ProjectTime> ProjectDistribution);

public sealed record RecentEntry(Guid Id, Guid ProjectId, string Title, DateOnly WorkDate,
    int MinutesSpent, EntrySensitivity Sensitivity);
public sealed record TechnologyUsage(string Name, int Uses);
public sealed record ProjectTime(Guid ProjectId, string Name, int EntryCount, long Minutes);

public sealed record DailyActivity(DateOnly Date, long Minutes, int EntryCount)
{
    public bool IsWorkingDay { get; init; }
}
public sealed record WeeklyActivity(DateOnly WeekStart, DateOnly WeekEnd, IReadOnlyList<DailyActivity> Days);
