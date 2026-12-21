import { useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { categories, readable } from "./data";
import { loadTags, useRead } from "./entryApi";
import type { Project } from "./projects";

export const filterNames = [
  "q",
  "from",
  "to",
  "projectId",
  "tag",
  "category",
  "sensitivity",
  "hasEvidence",
] as const;
type Filter = (typeof filterNames)[number];
const orders = {
  newest: "Newest first",
  oldest: "Oldest first",
  longest: "Longest first",
  shortest: "Shortest first",
};
const labels = {
  q: "Search",
  from: "From",
  to: "To",
  projectId: "Project",
  tag: "Technology",
  category: "Category",
  sensitivity: "Sensitivity",
  hasEvidence: "Evidence",
};
type Options = { value: string; label: string }[];

export function EntryFilters({
  params,
  projects,
  revision,
  update,
  clear,
}: {
  params: URLSearchParams;
  projects: Project[];
  revision: number;
  update: (name: string, value: string) => void;
  clear: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const tags = useRead("/api/tags", revision, loadTags);
  const value = (key: Filter) => params.get(key) ?? "";
  const active = filterNames.filter((key) => value(key));
  const options: Partial<Record<Filter, Options>> = {
    projectId: projects.map((p) => ({ value: p.id, label: p.name })),
    tag: (tags.data ?? []).map((t) => ({ value: t.name, label: t.name })),
    category: categories.map((c) => ({ value: c, label: readable(c) })),
    sensitivity: [
      { value: "Private", label: "Private" },
      { value: "ShareableSanitized", label: "Shareable sanitized" },
    ],
    hasEvidence: [
      { value: "true", label: "With evidence" },
      { value: "false", label: "Without evidence" },
    ],
  };
  function select(key: Filter, placeholder: string) {
    const choices = options[key]!;
    const current = value(key);
    return (
      <Label>
        {labels[key]}
        <select
          aria-label={"Filter by " + labels[key].toLowerCase()}
          value={current}
          onChange={(e) => update(key, e.target.value)}
        >
          <option value="">{placeholder}</option>
          {current && !choices.some((item) => item.value === current) && (
            <option value={current}>{current}</option>
          )}
          {choices.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </Label>
    );
  }
  const sort = params.get("sort") || "newest";
  return (
    <section aria-label="Search and filters" className="entry-filters">
      <div className="entry-search">
        <div className="relative min-w-0">
          <Search
            size={15}
            aria-hidden
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            aria-label="Search work entries"
            className="pl-9 pr-9"
            type="search"
            placeholder="Search entries, notes and technologies…"
            maxLength={100}
            value={value("q")}
            onChange={(e) => update("q", e.target.value)}
          />
        </div>
        <Button
          variant="outline"
          className="filter-toggle"
          aria-expanded={expanded}
          aria-controls="entry-options"
          onClick={() => setExpanded(!expanded)}
        >
          <SlidersHorizontal />
          Filters
        </Button>
        <select
          aria-label="Sort entries"
          value={sort}
          onChange={(e) =>
            update("sort", e.target.value === "newest" ? "" : e.target.value)
          }
        >
          {Object.entries(orders).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div
        id="entry-options"
        className="entry-options"
        data-expanded={expanded}
      >
        {(["from", "to"] as const).map((key) => (
          <Label key={key}>
            {labels[key]}
            <Input
              type="date"
              min="0001-01-02"
              max="9999-12-30"
              value={value(key)}
              onChange={(e) => update(key, e.target.value)}
            />
          </Label>
        ))}
        {select("projectId", "All projects")}
        {select("tag", tags.loading ? "Loading…" : "All technologies")}
        {select("category", "All categories")}
        {select("sensitivity", "Any sensitivity")}
        {select("hasEvidence", "Any evidence")}
      </div>
      {tags.error && (
        <p role="alert" className="text-xs">
          Technologies unavailable.{" "}
          <button className="underline" onClick={tags.retry}>
            Retry
          </button>
        </p>
      )}
      {(active.length > 0 || sort !== "newest") && (
        <div className="flex flex-wrap items-center gap-1.5">
          {active.map((key) => {
            const description =
              options[key]?.find((item) => item.value === value(key))?.label ??
              value(key);
            return (
              <button
                type="button"
                className="flex max-w-full items-center gap-1.5 rounded-md border border-primary/20 bg-primary/5 px-2 py-1 text-xs hover:bg-primary/10"
                key={key}
                aria-label={"Remove " + labels[key].toLowerCase() + " filter"}
                onClick={() => update(key, "")}
              >
                <span className="truncate">
                  <span className="text-muted-foreground">
                    {labels[key]} ·{" "}
                  </span>
                  {description}
                </span>
                <X size={12} className="shrink-0" />
              </button>
            );
          })}
          <Button
            variant="ghost"
            size="sm"
            className="text-xs text-muted-foreground"
            onClick={clear}
          >
            Clear filters
          </Button>
        </div>
      )}
    </section>
  );
}
