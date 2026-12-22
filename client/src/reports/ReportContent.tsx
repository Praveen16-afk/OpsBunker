import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  ChartNoAxesColumn,
  ChevronRight,
  Clock3,
  FolderKanban,
  Lightbulb,
  ListChecks,
  Paperclip,
  Target,
  TriangleAlert,
} from "lucide-react";
import { colors, duration, pretty } from "../data";
import { projectColor } from "../projects";
import type { WorkReport } from "./report";

export function ReportMetrics({ report: r }: { report: WorkReport }) {
  const metrics = [
    {
      icon: Clock3,
      label: "Logged time",
      value: duration(r.totalMinutes),
      detail: r.totalMinutes + (r.totalMinutes === 1 ? " minute" : " minutes"),
    },
    {
      icon: BookOpen,
      label: "Work entries",
      value: r.entryCount,
      detail:
        r.projectContributions.length +
        (r.projectContributions.length === 1 ? " project" : " projects"),
    },
    {
      icon: CalendarCheck,
      label: "Active days",
      value: r.activeDays,
      detail: `${r.loggedScheduledDays} of ${r.scheduledDays} scheduled days logged`,
    },
    {
      icon: Paperclip,
      label: "Evidence",
      value: r.evidenceReferenceCount,
      detail:
        r.entriesWithEvidence === 0
          ? "No references"
          : "Across " +
            r.entriesWithEvidence +
            (r.entriesWithEvidence === 1 ? " entry" : " entries"),
    },
  ];
  return (
    <section className="metrics" aria-label="Report summary">
      {metrics.map(({ icon: Icon, label, value, detail }, i) => (
        <div key={label} className="panel metric">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Icon size={16} color={colors[i]} />
            {label}
          </div>
          <strong>{value}</strong>
          <small>{detail}</small>
        </div>
      ))}
    </section>
  );
}

export function Breakdown({ report: r }: { report: WorkReport }) {
  return (
    <div className="charts">
      <section className="panel graph">
        <h2 className="flex items-center gap-2">
          <FolderKanban size={16} className="text-muted-foreground" />
          Project contributions
        </h2>
        <div
          className="my-4 flex h-2 overflow-hidden rounded bg-muted"
          aria-hidden
        >
          {r.projectContributions.map((p) => (
            <span
              key={p.projectId}
              style={{
                backgroundColor: projectColor(p.projectId),
                flex: p.minutes,
              }}
            />
          ))}
        </div>
        <div className="divide-y">
          {r.projectContributions.map((p) => (
            <details key={p.projectId} className="group">
              <summary className="flex cursor-pointer list-none items-center gap-2 py-3 text-[13px]">
                <ChevronRight
                  size={14}
                  className="shrink-0 text-muted-foreground group-open:rotate-90"
                />
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ backgroundColor: projectColor(p.projectId) }}
                />
                <span className="min-w-0 flex-1 break-words font-medium wrap-anywhere">
                  {p.name}
                </span>
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  {p.entryCount} {p.entryCount === 1 ? "entry" : "entries"}
                </span>
                <span className="text-right font-mono sm:w-20">
                  {duration(p.minutes)}
                </span>
                <span className="w-16 text-right font-mono text-xs text-muted-foreground">
                  {p.timePercentage}%
                </span>
              </summary>
              <ul className="mb-3 grid gap-2 border-l pl-3 text-[13px]">
                {p.tasks.map((t) => (
                  <li key={t.entryId} className="flex items-baseline gap-3">
                    <small>{pretty(t.workDate)}</small>
                    <Link
                      className="min-w-0 flex-1 wrap-anywhere hover:text-primary"
                      to={"/entries/" + t.entryId}
                    >
                      {t.title}
                    </Link>
                    <span className="font-mono text-xs text-muted-foreground">
                      {duration(t.minutes)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>
      <section className="panel graph">
        <h2 className="flex items-center gap-2">
          <ChartNoAxesColumn size={16} className="text-muted-foreground" />
          Technology usage
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Entries using each technology
        </p>
        {r.technologyUsage.length ? (
          <ul className="mt-4 grid max-h-64 gap-3 overflow-y-auto">
            {r.technologyUsage.map((t, i) => (
              <li
                key={t.name}
                className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] items-center gap-3 text-[13px]"
              >
                <span className="truncate" title={t.name}>
                  {t.name}
                </span>
                <span className="h-1.5 rounded bg-muted">
                  <span
                    className="block h-full rounded"
                    style={{
                      width: (t.uses / r.entryCount) * 100 + "%",
                      backgroundColor: colors[i % colors.length],
                    }}
                  />
                </span>
                <span className="font-mono text-xs text-muted-foreground">
                  {t.uses}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="py-6 text-sm text-muted-foreground">
            No technologies recorded.
          </p>
        )}
      </section>
    </div>
  );
}

export function Results({ report: r }: { report: WorkReport }) {
  return (
    <>
      <section className="panel graph">
        <h2 className="flex items-center gap-2">
          <Target size={16} color={colors[0]} />
          Accomplishments
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Review entries with a recorded outcome or impact before sharing.
        </p>
        {!r.accomplishments.length ? (
          <p className="mt-4 text-sm text-muted-foreground">
            No outcomes or impact recorded.
          </p>
        ) : (
          <div className="mt-2 divide-y">
            {r.accomplishments.map((a) => (
              <article key={a.entryId} className="grid gap-2 py-4 last:pb-0">
                <small className="wrap-anywhere">
                  {a.workDate} · {a.projectName}
                </small>
                <Link
                  to={"/entries/" + a.entryId}
                  className="w-fit max-w-full font-medium wrap-anywhere hover:text-primary"
                >
                  {a.title}{" "}
                  <ArrowUpRight
                    size={13}
                    className="inline text-muted-foreground"
                  />
                </Link>
                <dl className="grid gap-2 text-[13px] leading-relaxed">
                  {[
                    ["Outcome", a.outcome],
                    ["Impact", a.impact],
                  ].map(
                    ([key, text]) =>
                      text && (
                        <div
                          key={key}
                          className="grid gap-1 sm:grid-cols-[5rem_minmax(0,1fr)]"
                        >
                          <dt className="text-muted-foreground">{key}</dt>
                          <dd className="whitespace-pre-wrap wrap-anywhere">
                            {text}
                          </dd>
                        </div>
                      ),
                  )}
                </dl>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="grid gap-3 lg:grid-cols-3">
        {[
          {
            heading: "Blockers",
            notes: r.blockers,
            icon: TriangleAlert,
            color: colors[3],
          },
          {
            heading: "Learnings",
            notes: r.learnings,
            icon: Lightbulb,
            color: colors[1],
          },
          {
            heading: "Next steps",
            notes: r.nextSteps,
            icon: ListChecks,
            color: colors[2],
          },
        ].map(({ heading, notes, icon: Icon, color }) => (
          <div className="panel graph" key={heading}>
            <h2 className="flex items-center gap-2">
              <Icon size={16} color={color} />
              {heading}
            </h2>
            {notes.length ? (
              <ul className="mt-3 grid gap-4">
                {notes.map((n) => (
                  <li
                    key={n.entryId}
                    className="grid gap-1 text-[13px] leading-relaxed wrap-anywhere"
                  >
                    <Link
                      to={"/entries/" + n.entryId}
                      className="text-xs text-muted-foreground hover:text-primary"
                    >
                      {n.workDate} · {n.projectName}
                    </Link>
                    <p className="whitespace-pre-wrap">{n.text}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[13px] text-muted-foreground">
                None recorded.
              </p>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
