using System.ComponentModel.DataAnnotations;

namespace OpsBunker.API.Features.Entries;

// Runtime limits may be tightened without changing the schema or invalidating old rows.
public sealed class EntryLimits
{
    public const int MaxTitle = 512, MaxDescription = 20000, MaxNotes = 10000, MaxTagName = 128;

    [Range(1, MaxTitle)] public int Title { get; init; } = 160;
    [Range(1, MaxDescription)] public int Description { get; init; } = 5000;
    [Range(1, MaxNotes)] public int Outcome { get; init; } = 2000;
    [Range(1, MaxNotes)] public int Impact { get; init; } = 2000;
    [Range(1, MaxNotes)] public int Blockers { get; init; } = 2000;
    [Range(1, MaxNotes)] public int Learnings { get; init; } = 4000;
    [Range(1, MaxNotes)] public int NextSteps { get; init; } = 2000;
    [Range(1, MaxTagName)] public int TagName { get; init; } = 64;
    [Range(1, 100)] public int TagsPerEntry { get; init; } = 32;
}
