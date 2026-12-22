import {
  AreaChart,
  Area,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
} from "recharts";
import {
  Clock3,
  BookOpen,
  FolderKanban,
  Paperclip,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { colors, duration, pretty } from "./data";
import type { DashboardOverview, useAnalytics } from "./dashboardApi";

type Props = {
  data: DashboardOverview;
  analytics: ReturnType<typeof useAnalytics>;
};

export default function Overview({ data, analytics }: Props) {
  const week = analytics.activity.data;
  const current = week?.weekStart === data.weekStart ? week.days : [];
  const scheduled = current.filter((d) => d.isWorkingDay);
  const metrics = [
    {
      label: "Weekly hours",
      Icon: Clock3,
      value: duration(data.weekMinutes),
      detail: scheduled.length
        ? `${scheduled.filter((d) => d.entryCount).length}/${scheduled.length} workdays`
        : "This week",
      color: colors[0],
      points: current.map((d) => d.minutes),
    },
    {
      label: "Total entries",
      Icon: BookOpen,
      value: data.totalEntries,
      detail: data.entriesThisWeek + " this week",
      color: colors[1],
      points: current.map((d) => d.entryCount),
    },
    {
      label: "Active projects",
      Icon: FolderKanban,
      value: data.activeProjects,
      detail: "In progress",
      color: colors[2],
      points: [],
    },
    {
      label: "Evidence coverage",
      Icon: Paperclip,
      value: data.evidenceCoveragePercentage + "%",
      detail:
        data.entriesWithEvidence +
        " of " +
        data.totalEntries +
        (data.totalEntries === 1 ? " entry" : " entries"),
      color: colors[3],
      points: [],
    },
  ];
  return (
    <>
      <section className="metrics">
        {metrics.map(({ label, Icon, value, detail, color, points }, i) => (
          <div className="panel metric" key={label}>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Icon size={16} color={color} />
              {label}
            </div>
            <strong>{value}</strong>
            <small>{detail}</small>
            {points.some((v) => v > 0) && (
              <div className="spark" aria-hidden>
                <ResponsiveContainer>
                  <AreaChart
                    data={points.map((y) => ({ y }))}
                    accessibilityLayer={false}
                  >
                    <Fade id={"mini" + i} color={color} />
                    <Area
                      type="monotone"
                      dataKey="y"
                      strokeWidth={1.7}
                      stroke={color}
                      fill={"url(#mini" + i + ")"}
                      fillOpacity={1}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        ))}
      </section>
      <Charts data={data} analytics={analytics} />
    </>
  );
}
function Fade({ id, color }: { id: string; color: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
        <stop stopColor={color} stopOpacity=".35" />
        <stop offset="1" stopColor={color} stopOpacity=".01" />
      </linearGradient>
    </defs>
  );
}
function shifted(date: string, offset: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

function Charts({ data: overview, analytics }: Props) {
  const { week, selectWeek, activity } = analytics;
  const start = week || overview.weekStart;
  const end = shifted(start, 6);
  const label = (date: string) =>
    date.slice(0, 4) === overview.today.slice(0, 4) &&
    start.slice(0, 4) === end.slice(0, 4)
      ? pretty(date)
      : pretty(date) + ", " + date.slice(0, 4);
  const data =
    activity.data?.days.map((d) => ({
      ...d,
      label: new Date(d.date + "T12:00").toLocaleDateString("en-US", {
        weekday: "short",
      }),
      hours: d.minutes / 60,
    })) ?? [];
  const ranked = overview.technologyUsage.map((t) => ({
    name: t.name,
    value: t.uses,
  }));
  const total = ranked.reduce((n, t) => n + t.value, 0);
  const slices =
    ranked.length > 5
      ? [
          ...ranked.slice(0, 4),
          {
            name: "All remaining tags",
            value: ranked.slice(4).reduce((n, t) => n + t.value, 0),
          },
        ]
      : ranked;
  const usage = slices.map((tag, i) => ({ ...tag, fill: colors[i] }));
  return (
    <section className="charts">
      <div className="panel graph">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>Weekly activity</h2>
          <div className="flex items-center gap-1 text-xs">
            {start !== overview.weekStart && (
              <button
                className="rounded px-2 py-1 hover:bg-muted"
                onClick={() => selectWeek("")}
              >
                This week
              </button>
            )}
            <div className="flex items-center gap-1 rounded-md border">
              <button
                className="rounded p-1.5 hover:bg-muted"
                aria-label="Previous week"
                disabled={start <= "0001-01-08"}
                onClick={() => selectWeek(shifted(start, -7))}
              >
                <ChevronLeft size={14} />
              </button>
              <span aria-live="polite">
                {label(start)} – {label(end)}
              </span>
              <button
                className="rounded p-1.5 hover:bg-muted disabled:opacity-40"
                aria-label="Next week"
                disabled={start >= "9999-12-20"}
                onClick={() => selectWeek(shifted(start, 7))}
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
        {activity.loading ? (
          <div
            role="status"
            aria-label="Loading weekly activity"
            className="mt-5 h-44 animate-pulse rounded bg-muted/50"
          />
        ) : activity.error ? (
          <div
            role="alert"
            className="grid h-44 content-center justify-items-center gap-2 text-muted-foreground"
          >
            Couldn’t load weekly activity.
            <button className="underline" onClick={activity.retry}>
              Retry activity
            </button>
          </div>
        ) : !data.some((d) => d.hours) ? (
          <p className="grid h-44 place-items-center text-muted-foreground">
            No hours logged for this period.
          </p>
        ) : (
          <div className="mt-5 h-[190px]">
            <ResponsiveContainer>
              <AreaChart
                data={data}
                margin={{ top: 8, right: 17, bottom: 0, left: 0 }}
              >
                <Fade id="area" color="#8b5cf6" />
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tickMargin={10}
                  interval={0}
                  fontSize={12}
                  stroke="var(--muted-foreground)"
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width="auto"
                  tickMargin={10}
                  unit="h"
                  fontSize={12}
                  stroke="var(--muted-foreground)"
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                  }}
                  formatter={(v) => [
                    duration(Math.round(Number(v) * 60)),
                    "Logged",
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="hours"
                  stroke="#996aff"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "var(--card)", strokeWidth: 2 }}
                  fill="url(#area)"
                  fillOpacity={1}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      <div className="panel graph">
        <h2>Technology usage</h2>
        {!total ? (
          <p className="grid h-44 place-items-center text-muted-foreground">
            No technologies logged yet.
          </p>
        ) : (
          <div className="usage">
            <div className="ringplot">
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={usage}
                    dataKey="value"
                    innerRadius="76%"
                    outerRadius="99%"
                    paddingAngle={3}
                    cornerRadius={3}
                    stroke="none"
                    startAngle={90}
                    endAngle={-270}
                    isAnimationActive={false}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 grid content-center text-center">
                <strong className="text-2xl">{total}</strong>
                <small>Tag uses</small>
              </div>
            </div>
            <ul className="min-w-0 grow space-y-3">
              {usage.map((u, i) => (
                <li className="flex items-center gap-2 text-[13px]" key={i}>
                  <i
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: u.fill }}
                  />
                  <span className="truncate" title={u.name}>
                    {u.name}
                  </span>
                  <span className="ml-auto font-mono text-muted-foreground">
                    {Math.round((u.value / total) * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
