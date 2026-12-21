import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "./lib/api";
import { colors } from "./data";

export const statuses = [
  "Planned",
  "Active",
  "OnHold",
  "Completed",
  "Archived",
] as const;
export type Project = {
  id: string;
  createdAt: string;
  updatedAt: string;
  name: string;
  description: string | null;
  organizationAlias: string | null;
  startDate: string;
  endDate: string | null;
  status: (typeof statuses)[number];
};
export const statusLabel = (status: Project["status"]) =>
  status === "OnHold" ? "On hold" : status;

export type ProjectAction =
  | { kind: "create" }
  | { kind: "edit" | "archive" | "delete"; project: Project };
export type OpenProjectDialog = (action: ProjectAction) => void;

export const projectColor = (id: string) =>
  colors[parseInt(id.slice(0, 4), 16) % colors.length];

type Page = { items: Project[]; total: number };
export function useProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [version, reload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const items: Project[] = [];
      for (let page = 1; ; page++) {
        const data = await api<Page>(
          `/api/projects?page=${page}&pageSize=100`,
          { signal: controller.signal },
        );
        items.push(...data.items);
        if (!data.items.length || items.length >= data.total) break;
      }
      if (!controller.signal.aborted)
        setProjects(items.sort((a, b) => a.name.localeCompare(b.name)));
    }
    setLoading(true);
    setError("");
    load()
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [version]);
  return {
    projects,
    loading,
    error,
    retry: () => reload((v) => v + 1),
    updated: useCallback((next: Project | null, id?: string) => {
      setProjects((list) => {
        const rest = list.filter((p) => p.id !== (next?.id ?? id));
        return next
          ? [...rest, next].sort((a, b) => a.name.localeCompare(b.name))
          : rest;
      });
    }, []),
  };
}
