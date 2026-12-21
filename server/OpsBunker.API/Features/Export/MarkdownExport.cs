using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace OpsBunker.API.Features.Export;

public static class MarkdownExport
{
    private static readonly Regex ReferenceId = new(@"\A[A-Za-z0-9][A-Za-z0-9_-]{0,79}\z",
        RegexOptions.CultureInvariant | RegexOptions.NonBacktracking);

    private static string Text(string value)
    {
        ExportSafety.CheckText(value);
        var flat = string.Join(' ', value.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));
        var escaped = new StringBuilder();
        foreach (var c in flat)
        {
            if (char.IsControl(c) || char.GetUnicodeCategory(c) == UnicodeCategory.Format) continue;
            switch (c)
            {
                case '&': escaped.Append("&amp;"); break;
                case '<': escaped.Append("&lt;"); break;
                case '>': escaped.Append("&gt;"); break;
                default:
                    if (@"\`*_{}[]()!|~".Contains(c) || (escaped.Length == 0 && "#-+".Contains(c)))
                        escaped.Append('\\');
                    escaped.Append(c);
                    break;
            }
        }
        return escaped.ToString();
    }

    private static string Duration(long minutes) => FormattableString.Invariant($"{minutes / 60}h {minutes % 60}m");
    private static string Date(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    public static string Render(IReadOnlyList<ProfessionalEntry> entries, IReadOnlyList<ProfessionalEvidence> evidence,
        DateOnly? from, DateOnly? to)
    {
        var period = (from, to) switch
        {
            ({ } first, { } last) => $"{Date(first)} to {Date(last)}",
            ({ } first, null) => $"From {Date(first)}",
            (null, { } last) => $"Through {Date(last)}",
            _ => "All dates"
        };
        var md = new StringBuilder("# Work report\n\n");
        md.AppendLine(period).AppendLine();
        if (entries.Count == 0)
            return md.AppendLine("No shareable entries in this selection.").ToString();

        md.AppendLine($"**Logged time** {Duration(entries.Sum(e => (long)e.MinutesSpent))} · **Entries** {entries.Count}");
        var references = evidence.ToLookup(r => r.WorkEntryId);
        foreach (var project in entries.GroupBy(e => e.ProjectId)
            .OrderBy(group => group.First().ProjectName, StringComparer.Ordinal).ThenBy(group => group.Key))
        {
            md.AppendLine().AppendLine($"## {Text(project.First().ProjectName)}").AppendLine()
                .AppendLine($"**Project time** {Duration(project.Sum(e => (long)e.MinutesSpent))}");
            foreach (var day in project.GroupBy(e => e.WorkDate).OrderBy(group => group.Key))
            {
                md.AppendLine().AppendLine($"### {Date(day.Key)}").AppendLine();
                foreach (var task in day.OrderBy(e => e.Title, StringComparer.Ordinal).ThenBy(e => e.Id))
                {
                    var result = !string.IsNullOrWhiteSpace(task.Outcome) || !string.IsNullOrWhiteSpace(task.Impact);
                    var label = result ? "Accomplishment for review — " : "";
                    md.AppendLine($"- {label}**{Text(task.Title)}** · {Duration(task.MinutesSpent)}");
                    if (task.Tags.Length > 0)
                        md.AppendLine("  - Technologies — " + string.Join(", ", task.Tags.Select(Text)));
                    if (!string.IsNullOrWhiteSpace(task.Outcome))
                        md.AppendLine("  - Recorded outcome — " + Text(task.Outcome));
                    if (!string.IsNullOrWhiteSpace(task.Impact))
                        md.AppendLine("  - Impact — " + Text(task.Impact));
                    if (!string.IsNullOrWhiteSpace(task.Learnings))
                        md.AppendLine("  - Learnings — " + Text(task.Learnings));
                    foreach (var reference in references[task.Id])
                    {
                        var code = reference.ExternalReference;
                        var suffix = code is not null && ReferenceId.IsMatch(code) ? " · " + Text(code) : "";
                        md.AppendLine("  - Evidence — " + Text(reference.Label) + suffix);
                    }
                }
            }
        }
        return md.ToString();
    }
}
