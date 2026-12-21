import { useEffect, useState } from "react";
import { api, ApiError, errorMessage } from "./lib/api";
import type { Entry } from "./data";

export type Page<T> = {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
};
type Path = `/api/${string}`;

export function entryError(err: unknown) {
  if (err instanceof ApiError) {
    if (err.status === 404)
      return "The entry or project was removed or is unavailable.";
    if (err.status === 409)
      return "The entry or project changed. Check that the project is active and try again.";
    if (err.status === 400)
      return (
        err.validation ||
        "Check the dates, duration and field lengths, then try again."
      );
  }
  return errorMessage(err);
}

async function read<T>(path: Path, signal: AbortSignal) {
  return api<T>(path, { signal });
}

async function allPages<T>(path: Path, signal: AbortSignal) {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const data = await api<Page<T>>(`${path}?pageSize=100&page=${page}`, {
      signal,
    });
    items.push(...data.items);
    if (items.length >= data.total || data.items.length === 0) return items;
  }
}

export const loadEntries = allPages<Entry>;
export const loadTags = allPages<{ name: string; id: string }>;

// Discard responses for earlier filters and abort unfinished requests during navigation.
export function useRead<T>(
  path: Path | null,
  revision = 0,
  load: (path: Path, signal: AbortSignal) => Promise<T> = read<T>,
) {
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([path, revision, attempt]);
  const [result, setResult] = useState<{
    key: string;
    data?: T;
    error?: string;
  }>();
  useEffect(() => {
    if (!path) {
      setResult(undefined);
      return;
    }
    const controller = new AbortController();
    load(path, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data });
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setResult({ key, error: entryError(err) });
      });
    return () => controller.abort();
  }, [path, key, load]);
  const current = result?.key === key ? result : undefined;
  return {
    data: current?.data,
    loading: !!path && !current,
    error: current?.error,
    retry: () => setAttempt((n) => n + 1),
  };
}

export function useSearchPending(value: string) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (value === settled) return;
    const timer = window.setTimeout(() => setSettled(value), 300);
    return () => window.clearTimeout(timer);
  }, [value, settled]);
  return value !== settled;
}
