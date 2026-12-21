export const colors = ["#9065fa", "#579aff", "#37c6ab", "#f4b65a", "#ec82b7"];
export const categories = [
  "Development",
  "BugFix",
  "Testing",
  "CodeReview",
  "Research",
  "Documentation",
  "Meeting",
  "Training",
  "Deployment",
  "Other",
] as const;
export const notes = {
  outcome: "Outcome",
  impact: "Impact",
  blockers: "Blockers",
  learnings: "Learnings",
  nextSteps: "Next steps",
};
export type NoteKey = keyof typeof notes;
export type Entry = {
  id: string;
  projectId: string;
  workDate: string;
  title: string;
  description: string;
  minutesSpent: number;
  tags: string[];
  category: (typeof categories)[number] | null;
  sensitivity: "Private" | "ShareableSanitized";
  createdAt: string;
  updatedAt: string;
} & Record<NoteKey, string | null>;

export const readable = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1 $2");
export const defaultZone = "Asia/Kolkata";
export function day(offset = 0, timeZone = defaultZone) {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const date = new Date(today + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
export function pretty(date: string) {
  return new Date(date + "T12:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}
export function duration(m: number) {
  return (
    [
      Math.floor(m / 60) ? Math.floor(m / 60) + "h" : "",
      m % 60 ? (m % 60) + "m" : "",
    ]
      .filter(Boolean)
      .join(" ") || "0h"
  );
}
