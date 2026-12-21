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
  ChevronDown,
} from "lucide-react";
import { day, colors, duration, type Entry } from "./data";
import { useState } from "react";
import { useAuth } from "./auth/AuthContext";

export default function Overview({
  entries,
  active,
}: {
  entries: Entry[];
  active: number;
}) {
  return (
    <>
      <Metrics entries={entries} active={active} />
      <Charts entries={entries} />
    </>
  );
}

function activity(entries: Entry[], offset: number, timeZone?: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = day(i - 6 - offset, timeZone);
    return {
      date,
      label: new Date(date + "T12:00").toLocaleDateString("en-US", {
        weekday: "short",
      }),
      hours:
        entries
          .filter((e) => e.workDate === date)
          .reduce((s, e) => s + e.minutesSpent, 0) / 60,
    };
  });
}
export function Metrics({
  entries,
  active,
}: {
  entries: Entry[];
  active: number;
}) {
  const { owner } = useAuth();
  const series = activity(entries, 0, owner?.timeZone);
  const recent = entries.filter(
    (e) => e.workDate >= series[0].date && e.workDate <= series[6].date,
  );
  const metrics = [
    {
      label: "Weekly hours",
      Icon: Clock3,
      value: duration(recent.reduce((s, e) => s + e.minutesSpent, 0)),
      detail: "Last 7 days",
      color: colors[0],
      points: series.map((s) => s.hours),
    },
    {
      label: "Total entries",
      Icon: BookOpen,
      value: entries.length,
      detail: "+" + recent.length + " this week",
      color: colors[1],
      points: series.map(
        (s) => recent.filter((e) => e.workDate === s.date).length,
      ),
    },
    {
      label: "Active projects",
      Icon: FolderKanban,
      value: active,
      detail: "In progress",
      color: colors[2],
      points: [],
    },
    {
      label: "Evidence coverage",
      Icon: Paperclip,
      value: "—",
      detail: "Not available yet",
      color: colors[3],
      points: [],
    },
  ];
  return (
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
export function Charts({ entries }: { entries: Entry[] }) {
  const [offset, setOffset] = useState(0);
  const { owner } = useAuth();
  const data = activity(entries, offset, owner?.timeZone);
  const counts = new Map<string, number>();
  for (const e of entries)
    for (const tag of e.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  const ranked = Array.from(counts, ([name, value]) => ({ name, value })).sort(
    (a, b) => b.value - a.value,
  );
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
        <div className="flex items-center justify-between">
          <h2>Weekly activity</h2>
          <label className="relative">
            <select
              aria-label="Activity period"
              value={offset}
              onChange={(e) => setOffset(+e.target.value)}
              className="appearance-none rounded-md border py-1 pl-2 pr-7 text-xs"
            >
              <option value="0">Last 7 days</option>
              <option value="7">Previous 7 days</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2 top-2"
              size={13}
            />
          </label>
        </div>
        {!data.some((d) => d.hours) ? (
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
                  width={33}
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
        {!usage.length ? (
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
              {usage.map((u) => (
                <li
                  className="flex items-center gap-2 text-[13px]"
                  key={u.name}
                >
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
