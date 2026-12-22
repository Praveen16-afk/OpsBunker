import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "./auth/AuthContext";
import {
  Archive,
  ArrowRight,
  CalendarDays,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  CirclePause,
  CircleDot,
  Ellipsis,
  FolderKanban,
  ListFilter,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { api, ApiError, errorMessage } from "./lib/api";
import { duration, type Entry } from "./data";
import { useRead, type Page } from "./entryApi";
import type { ProjectTime } from "./dashboardApi";
import {
  projectColor,
  statuses,
  statusLabel,
  type Project,
  type OpenProjectDialog,
} from "./projects";

const badge = {
  Planned: {
    Icon: CircleDashed,
    color: "bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  Active: {
    Icon: CircleDot,
    color: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  OnHold: {
    Icon: CirclePause,
    color: "bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  Completed: {
    Icon: CircleCheck,
    color: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  },
  Archived: { Icon: Archive, color: "bg-muted text-muted-foreground" },
};
function StatusBadge({ status }: { status: Project["status"] }) {
  const { Icon, color } = badge[status];
  return (
    <span
      className={
        "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium " +
        color
      }
    >
      <Icon size={13} />
      {statusLabel(status)}
    </span>
  );
}

function dateLabel(value: string, timeZone?: string) {
  const date = new Date(value.length === 10 ? value + "T12:00" : value);
  return date.toLocaleDateString("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function ProjectIcon({ id }: { id: string }) {
  return (
    <span
      className="grid size-9 shrink-0 place-items-center rounded-lg bg-current/10"
      style={{ color: projectColor(id) }}
    >
      <FolderKanban size={18} />
    </span>
  );
}

export function ProjectsLoading() {
  return (
    <div
      role="status"
      className="panel flex justify-center items-center gap-2 py-14 text-muted-foreground"
    >
      <LoaderCircle className="animate-spin text-primary" size={16} />
      Loading projects…
    </div>
  );
}
export function ProjectsError({
  message,
  retry,
}: {
  message: string;
  retry?: () => void;
}) {
  return (
    <div role="alert" className="panel space-y-3 p-8 text-center">
      <p>{message}</p>
      {retry ? (
        <Button variant="outline" onClick={retry}>
          Try again
        </Button>
      ) : (
        <Link className="inline-block text-primary underline" to="/projects">
          Back to projects
        </Link>
      )}
    </div>
  );
}

export type ProjectFilters = { query: string; status: string };
export const clearFilters = { query: "", status: "" };

type ProjectProps = { distribution: ProjectTime[]; open: OpenProjectDialog };
export function ProjectList({
  projects,
  distribution,
  open,
  filters,
  change,
}: ProjectProps & {
  projects: Project[];
  filters: ProjectFilters;
  change: (filters: ProjectFilters) => void;
}) {
  const { query, status } = filters;
  const term = query.trim().toLowerCase();
  const results = projects.filter(
    (p) =>
      (!status || p.status === status) &&
      (!term ||
        [p.name, p.organizationAlias, p.description].some((field) =>
          field?.toLowerCase().includes(term),
        )),
  );
  const linked = new Map(distribution.map((e) => [e.projectId, e]));
  return (
    <>
      <div className="welcome">
        <div className="flex items-center gap-3">
          <h1>Projects</h1>
          <span
            aria-live="polite"
            className="rounded-md border bg-card px-2 py-0.5 font-mono text-xs text-muted-foreground"
          >
            {results.length}
            {results.length !== projects.length && " / " + projects.length}
          </span>
        </div>
        <Button className="primary" onClick={() => open({ kind: "create" })}>
          <Plus />
          New project
        </Button>
      </div>
      {!projects.length ? (
        <section className="panel px-5 py-14 text-center">
          <FolderKanban className="mx-auto mb-3 text-violet-400" />
          <h2>No projects yet</h2>
          <p className="mt-1 text-muted-foreground">
            Create a project to start logging work.
          </p>
        </section>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-36 flex-1 sm:max-w-sm">
              <Search
                className="absolute left-3 top-2.5 text-muted-foreground"
                size={16}
              />
              <Input
                className="h-9 bg-card px-9"
                placeholder="Search…"
                aria-label="Search projects"
                value={query}
                onChange={(e) => change({ ...filters, query: e.target.value })}
              />
              {query && (
                <Button
                  className="absolute right-1 top-0.5 text-muted-foreground"
                  variant="ghost"
                  size="icon"
                  aria-label="Clear search"
                  onClick={() => change({ ...filters, query: "" })}
                >
                  <X />
                </Button>
              )}
            </div>
            <div className="relative">
              <ListFilter
                size={15}
                className="pointer-events-none absolute left-3 top-2.5 text-muted-foreground"
              />
              <select
                aria-label="Filter by status"
                className="h-9 appearance-none rounded-lg border bg-card pl-9 pr-8 text-[13px] hover:border-primary/50"
                value={status}
                onChange={(e) => change({ ...filters, status: e.target.value })}
              >
                <option value="">All statuses</option>
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                className="pointer-events-none absolute right-2.5 top-3 text-muted-foreground"
              />
            </div>
          </div>
          <section
            className="panel divide-y overflow-hidden"
            aria-label="Projects"
          >
            {!results.length && (
              <div className="space-y-3 px-5 py-10 text-center">
                <h2>No matching projects</h2>
                <Button variant="outline" onClick={() => change(clearFilters)}>
                  Clear filters
                </Button>
              </div>
            )}
            {results.length > 0 && (
              <div className="hidden grid-cols-[1fr_15rem_7rem_2.75rem] bg-muted/30 px-5 py-2.5 text-xs font-medium text-muted-foreground md:grid">
                <span>Project</span>
                <span>Dates</span>
                <span>Status</span>
              </div>
            )}
            {results.map((p) => (
              <div
                key={p.id}
                className="flex items-center pr-2 hover:bg-accent/50 md:pr-5"
              >
                <Link
                  to={"/projects/" + p.id}
                  className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-y-1 py-3.5 pl-3 focus-visible:-outline-offset-2 md:grid-cols-[1fr_15rem_7rem] md:pl-5"
                >
                  <div className="flex min-w-0 items-center gap-3 pr-3">
                    <ProjectIcon id={p.id} />
                    <div className="min-w-0">
                      <div className="truncate font-medium">{p.name}</div>
                      <small className="block">
                        {linked.get(p.id)?.entryCount ?? 0}{" "}
                        {linked.get(p.id)?.entryCount === 1
                          ? "entry"
                          : "entries"}{" "}
                        · {duration(linked.get(p.id)?.minutes ?? 0)}
                      </small>
                      {(p.organizationAlias || p.description) && (
                        <small className="truncate">
                          {p.organizationAlias || p.description}
                        </small>
                      )}
                    </div>
                  </div>
                  <span className="col-span-2 row-start-2 pl-12 text-xs text-muted-foreground md:col-span-1 md:row-start-auto md:pl-0 md:text-[13px]">
                    {dateLabel(p.startDate)}
                    {p.endDate && " – " + dateLabel(p.endDate)}
                  </span>
                  <StatusBadge status={p.status} />
                </Link>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={"Actions for " + p.name}
                    className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground md:ml-2"
                  >
                    <Ellipsis size={17} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem
                      onClick={() => open({ kind: "edit", project: p })}
                    >
                      <Pencil />
                      Edit project
                    </DropdownMenuItem>
                    {p.status !== "Archived" && (
                      <DropdownMenuItem
                        onClick={() => open({ kind: "archive", project: p })}
                      >
                        <Archive />
                        Archive project
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      disabled={linked.has(p.id)}
                      variant="destructive"
                      onClick={() => open({ kind: "delete", project: p })}
                    >
                      <Trash2 />
                      Delete project
                    </DropdownMenuItem>
                    {linked.has(p.id) && (
                      <small className="p-2">
                        Projects with entries cannot be deleted.
                      </small>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </section>
        </>
      )}
    </>
  );
}

export function ProjectDetails({
  id,
  project,
  distribution,
  open,
  updated,
  viewEntries,
}: ProjectProps & {
  id: string;
  project?: Project;
  updated: (p: Project | null, id?: string) => void;
  viewEntries: (id: string) => void;
}) {
  const { owner } = useAuth();
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">(
    "loading",
  );
  const [error, setError] = useState("");
  useEffect(() => {
    if (state !== "loading") return;
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
      setState("missing");
      return;
    }
    const controller = new AbortController();
    api<Project>(`/api/projects/${id}`, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        updated(result);
        setState("ready");
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 404) {
          updated(null, id);
          setState("missing");
        } else {
          setError(errorMessage(err));
          setState("error");
        }
      });
    return () => controller.abort();
  }, [id, state, updated]);

  if (state === "loading") return <ProjectsLoading />;
  if (state === "error")
    return <ProjectsError message={error} retry={() => setState("loading")} />;
  if (!project || state === "missing")
    return <ProjectsError message="Project not found." />;
  const p = project;
  const stats = distribution.find((e) => e.projectId === p.id);
  const count = stats?.entryCount ?? 0;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <ProjectIcon id={p.id} />
          <h1 className="wrap-anywhere">{p.name}</h1>
        </div>
        <Button
          className="primary"
          onClick={() => open({ kind: "edit", project: p })}
        >
          <Pencil />
          Edit project
        </Button>
      </div>
      <div className="grid min-w-0 items-start gap-4 md:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section className="panel divide-y">
          <div className="space-y-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2>Overview</h2>
              <StatusBadge status={p.status} />
            </div>
            {p.description ? (
              <p className="whitespace-pre-wrap wrap-anywhere leading-relaxed">
                {p.description}
              </p>
            ) : (
              <p className="text-muted-foreground">No description added.</p>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-5 p-5 [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:text-muted-foreground">
            <div className="col-span-2">
              <dt>Organization alias</dt>
              <dd className="wrap-anywhere">{p.organizationAlias || "None"}</dd>
            </div>
            <div>
              <dt>Start date</dt>
              <dd>{dateLabel(p.startDate)}</dd>
            </div>
            <div>
              <dt>End date</dt>
              <dd>{p.endDate ? dateLabel(p.endDate) : "Not set"}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={14} />
              Created {dateLabel(p.createdAt, owner?.timeZone)}
            </span>
            <span>Updated {dateLabel(p.updatedAt, owner?.timeZone)}</span>
          </div>
        </section>
        <div className="grid gap-4">
          <section className="panel p-5">
            <h2>Logged work</h2>
            <dl className="mt-4 grid grid-cols-2 gap-2 [&_dt]:text-xs [&_dt]:text-muted-foreground [&_dd]:mt-1 [&_dd]:font-mono [&_dd]:text-lg">
              <div>
                <dt>Work entries</dt>
                <dd>{count}</dd>
              </div>
              <div>
                <dt>Time logged</dt>
                <dd>{duration(stats?.minutes ?? 0)}</dd>
              </div>
            </dl>
            {count > 0 && (
              <button
                className="mt-4 flex items-center gap-2 text-[13px] text-violet-700 hover:underline dark:text-violet-300"
                onClick={() => viewEntries(p.id)}
              >
                View entries
                <ArrowRight size={14} />
              </button>
            )}
          </section>
          <div className="panel p-2">
            {p.status !== "Archived" && (
              <Button
                variant="ghost"
                className="h-10 w-full justify-start gap-3"
                onClick={() => open({ kind: "archive", project: p })}
              >
                <Archive />
                Archive project
              </Button>
            )}
            <Button
              variant="ghost"
              className="h-10 w-full justify-start gap-3 text-red-700 dark:text-red-400"
              disabled={!!count}
              onClick={() => open({ kind: "delete", project: p })}
            >
              <Trash2 />
              Delete project
            </Button>
            {count > 0 && (
              <small className="px-3 pb-2">
                Projects with entries cannot be deleted.
              </small>
            )}
          </div>
        </div>
      </div>
      {count > 0 && <ProjectTimeline id={p.id} />}
    </>
  );
}

function ProjectTimeline({ id }: { id: string }) {
  const { data, error, retry } = useRead<Page<Entry>>(
    `/api/projects/${id}/entries?pageSize=5`,
  );
  return (
    <section className="panel divide-y text-sm" aria-label="Project timeline">
      <h2 className="px-5 py-4">Recent work</h2>
      {error ? (
        <div className="p-5" role="alert">
          {error}{" "}
          <Button variant="outline" onClick={retry}>
            Retry
          </Button>
        </div>
      ) : !data ? (
        <p className="p-5" role="status">
          Loading entries…
        </p>
      ) : (
        data.items.map((e) => (
          <Link
            key={e.id}
            to={"/entries/" + e.id}
            className="flex items-center gap-3 px-5 py-3 hover:bg-accent/50"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate">{e.title}</span>
              <small>{e.workDate}</small>
            </span>
            <span className="font-mono">{duration(e.minutesSpent)}</span>
          </Link>
        ))
      )}
    </section>
  );
}
