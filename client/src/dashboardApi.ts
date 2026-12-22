import { useEffect, useState } from "react";
import type { Entry } from "./data";
import { useRead } from "./entryApi";
import { analyticsChanged } from "./lib/api";

export type RecentEntry = Pick<
  Entry,
  "id" | "projectId" | "title" | "minutesSpent" | "workDate" | "sensitivity"
>;
export type ProjectTime = {
  projectId: string;
  name: string;
  entryCount: number;
  minutes: number;
};
export type DashboardOverview = {
  today: string;
  weekStart: string;
  todayMinutes: number;
  weekMinutes: number;
  monthMinutes: number;
  totalEntries: number;
  entriesThisWeek: number;
  activeProjects: number;
  entriesWithEvidence: number;
  evidenceCoveragePercentage: number;
  recentEntries: RecentEntry[];
  technologyUsage: { name: string; uses: number }[];
  projectDistribution: ProjectTime[];
};
export type WeeklyActivity = {
  weekStart: string;
  weekEnd: string;
  days: {
    date: string;
    minutes: number;
    entryCount: number;
    isWorkingDay: boolean;
  }[];
};

export function useAnalytics(view: "dashboard" | "projects" | null) {
  const [revision, refresh] = useState(0);
  const [week, selectWeek] = useState("");
  useEffect(() => {
    if (!view) return;
    const invalidate = () => refresh((n) => n + 1);
    window.addEventListener(analyticsChanged, invalidate);
    if (view === "dashboard") window.addEventListener("focus", invalidate);
    return () => {
      window.removeEventListener(analyticsChanged, invalidate);
      window.removeEventListener("focus", invalidate);
    };
  }, [view]);

  const overview = useRead<DashboardOverview>(
    view ? "/api/dashboard/overview" : null,
    revision,
  );
  const activity = useRead<WeeklyActivity>(
    view !== "dashboard"
      ? null
      : week
        ? `/api/dashboard/activity?weekStart=${week}`
        : "/api/dashboard/activity",
    revision,
  );
  return { overview, activity, week, selectWeek };
}
