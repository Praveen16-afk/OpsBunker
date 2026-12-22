import { duration } from "../data";

export type Period = {
  mode: "Weekly" | "Monthly" | "Custom";
  from: string;
  to: string;
};
type Source = { entryId: string; workDate: string; projectName: string };
export type ReportNote = Source & { text: string };
export type WorkReport = {
  from: string;
  to: string;
  totalMinutes: number;
  entryCount: number;
  activeDays: number;
  scheduledDays: number;
  loggedScheduledDays: number;
  evidenceReferenceCount: number;
  entriesWithEvidence: number;
  privateEntryCount: number;
  projectContributions: {
    projectId: string;
    name: string;
    minutes: number;
    timePercentage: number;
    entryCount: number;
    tasks: {
      entryId: string;
      workDate: string;
      title: string;
      minutes: number;
    }[];
  }[];
  technologyUsage: { name: string; uses: number }[];
  accomplishments: (Source & {
    title: string;
    outcome: string | null;
    impact: string | null;
  })[];
  blockers: ReportNote[];
  learnings: ReportNote[];
  nextSteps: ReportNote[];
};

const utc = (date: string) => new Date(date + "T00:00:00Z");
function iso(date: Date) {
  return date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999
    ? date.toISOString().slice(0, 10)
    : "";
}
function shift(date: string, days: number) {
  const value = utc(date);
  value.setUTCDate(value.getUTCDate() + days);
  return iso(value);
}

export function calendarPeriod(
  mode: "Weekly" | "Monthly",
  date: string,
): Period {
  const start = utc(date);
  if (mode === "Weekly") {
    const from = shift(date, -((start.getUTCDay() + 6) % 7));
    return { mode, from, to: shift(from, 6) };
  }
  start.setUTCDate(1);
  const from = iso(start);
  start.setUTCMonth(start.getUTCMonth() + 1, 0);
  return { mode, from, to: iso(start) };
}
export function valid(period: Period) {
  return (
    !!period.from &&
    !!period.to &&
    period.from >= "0001-01-02" &&
    period.to <= "9999-12-30" &&
    period.from <= period.to
  );
}
export function adjacent(period: Period, step: 1 | -1): Period | null {
  if (!valid(period)) return null;
  const { mode, from, to } = period;
  if (mode === "Monthly") {
    const target = utc(from);
    target.setUTCMonth(target.getUTCMonth() + step, 1);
    return iso(target) ? calendarPeriod(mode, iso(target)) : null;
  }
  const days = 1 + (utc(to).getTime() - utc(from).getTime()) / 86400000;
  return { mode, from: shift(from, step * days), to: shift(to, step * days) };
}
export function periodLabel(period: Period) {
  if (!valid(period)) return "Select dates";
  const format = new Intl.DateTimeFormat("en-US", {
    month: period.mode === "Monthly" ? "long" : "short",
    day: period.mode === "Monthly" ? undefined : "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  return format.formatRange(utc(period.from), utc(period.to));
}

const line = (s: string) => s.replace(/\s+/g, " ").trim();
export function reportText(r: WorkReport) {
  const text = [
    "Work report · " + r.from + " to " + r.to,
    "Logged time " +
      duration(r.totalMinutes) +
      " · Work entries " +
      r.entryCount +
      " · Active days " +
      r.activeDays,
    "Evidence references " +
      r.evidenceReferenceCount +
      " · Entries with evidence " +
      r.entriesWithEvidence,
    "",
    "Project contributions",
  ];
  for (const p of r.projectContributions) {
    text.push(
      line(p.name) +
        " — " +
        duration(p.minutes) +
        " (" +
        p.timePercentage +
        "%)",
    );
    for (const t of p.tasks)
      text.push(
        "  • " +
          t.workDate +
          " · " +
          line(t.title) +
          " — " +
          duration(t.minutes),
      );
  }
  if (r.technologyUsage.length)
    text.push(
      "",
      "Technology usage",
      ...r.technologyUsage.map(
        (t) =>
          "• " +
          line(t.name) +
          " — " +
          t.uses +
          (t.uses === 1 ? " entry" : " entries"),
      ),
    );
  if (r.accomplishments.length) text.push("", "Accomplishments for review");
  for (const result of r.accomplishments) {
    text.push(
      "• " +
        result.workDate +
        " · " +
        line(result.projectName) +
        " — " +
        line(result.title),
    );
    if (result.outcome) text.push("  Outcome — " + line(result.outcome));
    if (result.impact) text.push("  Impact — " + line(result.impact));
  }
  for (const [heading, notes] of [
    ["Blockers", r.blockers],
    ["Learnings", r.learnings],
    ["Next steps", r.nextSteps],
  ] as const) {
    if (notes.length)
      text.push(
        "",
        heading,
        ...notes.map(
          (n) =>
            "• " +
            n.workDate +
            " · " +
            line(n.projectName) +
            " — " +
            line(n.text),
        ),
      );
  }
  return text.join("\n");
}
