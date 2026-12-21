import { useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useMatch,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LoaderCircle,
  LockKeyhole,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from "@/components/ui/dialog";
import { useAuth } from "./auth/AuthContext";
import { api } from "./lib/api";
import {
  day,
  pretty,
  duration,
  notes,
  readable,
  type Entry,
  type NoteKey,
} from "./data";
import { entryError, useRead, type Page } from "./entryApi";
import { EntryForm } from "./EntryForm";
import { projectColor, type Project } from "./projects";

export function EntryLoading() {
  return (
    <div
      role="status"
      className="panel flex items-center justify-center gap-2 py-14 text-muted-foreground"
    >
      <LoaderCircle size={16} className="animate-spin text-primary" />
      Loading work entries…
    </div>
  );
}
export function EntryError({
  error,
  retry,
}: {
  error: string;
  retry: () => void;
}) {
  return (
    <div
      role="alert"
      className="panel grid justify-items-center gap-3 p-8 text-center"
    >
      <p>{error}</p>
      <Button variant="outline" onClick={retry}>
        Try again
      </Button>
    </div>
  );
}

export function EntryRows({
  entries,
  projects,
  recent = false,
}: {
  entries: Entry[];
  projects: Project[];
  recent?: boolean;
}) {
  const { owner } = useAuth();
  const { search } = useLocation();
  const today = day(0, owner?.timeZone),
    yesterday = day(-1, owner?.timeZone);
  return (
    <>
      <div className="row headings">
        <span>Task</span>
        <span>Project</span>
        <span>Date</span>
        <span>Duration</span>
        <span>Visibility</span>
      </div>
      {entries.map((e) => (
        <Link
          key={e.id}
          className="row task"
          to={"/entries/" + e.id + (recent ? "" : search)}
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-md bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <BookOpen size={15} />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-medium text-foreground">
                {e.title}
              </span>
              {!recent && (e.category || e.tags.length > 0) && (
                <small className="truncate">
                  {[e.category && readable(e.category), ...e.tags]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              )}
            </span>
          </span>
          <span className="flex min-w-0 items-center gap-2">
            <i
              className="size-2 shrink-0 rounded-full"
              style={{ background: projectColor(e.projectId) }}
            />
            <span className="truncate">
              {projects.find((p) => p.id === e.projectId)?.name ??
                "Unavailable project"}
            </span>
          </span>
          <span>
            {e.workDate === today
              ? "Today"
              : e.workDate === yesterday
                ? "Yesterday"
                : e.workDate.slice(0, 4) === today.slice(0, 4)
                  ? pretty(e.workDate)
                  : e.workDate}
          </span>
          <span className="font-mono">{duration(e.minutesSpent)}</span>
          <span
            className="inline-flex items-center gap-1 text-xs"
            title={readable(e.sensitivity)}
          >
            <LockKeyhole size={13} />
            {e.sensitivity === "Private" ? "Private" : "Sanitized"}
          </span>
        </Link>
      ))}
    </>
  );
}

export function Recent({
  entries,
  projects,
}: {
  entries: Entry[];
  projects: Project[];
}) {
  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4">
        <h2>Recent work entries</h2>
        <Link
          to="/entries"
          className="text-[13px] text-violet-600 hover:underline dark:text-violet-400"
        >
          View all
        </Link>
      </div>
      {entries.length ? (
        <EntryRows entries={entries.slice(0, 5)} projects={projects} recent />
      ) : (
        <p className="p-7 text-center text-muted-foreground">
          No work entries yet.
        </p>
      )}
    </section>
  );
}

type Props = {
  projects: Project[];
  createProject: () => void;
  revision: number;
};
const validId = (s: string) =>
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(s);
const validDate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  s >= "0001-01-02" &&
  s <= "9999-12-30" &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;

export function EntryList({ projects, createProject, revision }: Props) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { search } = useLocation();
  const from = params.get("from") ?? "",
    to = params.get("to") ?? "",
    project = params.get("projectId") ?? "";
  const current = Number(params.get("page") || 1);
  const page =
    Number.isInteger(current) && current > 0 && current <= 1000000
      ? current
      : 1;
  const pageSize = 10;
  const filtered = !!(project || from || to);
  const canLog = projects.some((p) => p.status !== "Archived");
  const invalid =
    (from && !validDate(from)) ||
    (to && !validDate(to)) ||
    (project && !validId(project))
      ? "Check your filters."
      : from && to && from > to
        ? "The end date must be on or after the start date."
        : "";
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  });
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  const path: `/api/${string}` = project
    ? `/api/projects/${project}/entries`
    : "/api/entries";
  const { data, loading, error, retry } = useRead<Page<Entry>>(
    invalid ? null : `${path}?${query}`,
    revision,
  );
  function update(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (name !== "page") next.delete("page");
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }
  const last = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));
  return (
    <>
      <div className="welcome">
        <div className="flex items-center gap-2">
          <h1>Work entries</h1>
          {data && (
            <span className="rounded-md border bg-card px-2 py-0.5 font-mono text-xs text-muted-foreground">
              {data.total}
            </span>
          )}
        </div>
        <Button
          className="primary"
          onClick={() =>
            canLog ? navigate("/entries/new" + search) : createProject()
          }
        >
          <Plus />
          {canLog ? "New entry" : "New project"}
        </Button>
      </div>
      <div className="entry-filters">
        <Label>
          Project
          <select
            aria-label="Filter by project"
            value={project}
            onChange={(e) => update("projectId", e.target.value)}
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Label>
        <Label>
          From
          <Input
            type="date"
            value={from}
            min="0001-01-02"
            max="9999-12-30"
            onChange={(e) => update("from", e.target.value)}
          />
        </Label>
        <Label>
          To
          <Input
            type="date"
            value={to}
            min="0001-01-02"
            max="9999-12-30"
            onChange={(e) => update("to", e.target.value)}
          />
        </Label>
        {filtered && (
          <Button
            variant="ghost"
            className="w-fit text-muted-foreground"
            onClick={() => setParams({}, { replace: true })}
          >
            Clear filters
          </Button>
        )}
      </div>
      {invalid ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {invalid}
        </p>
      ) : loading ? (
        <EntryLoading />
      ) : error ? (
        <EntryError error={error} retry={retry} />
      ) : (
        data && (
          <section className="panel overflow-hidden">
            {data.items.length > 0 ? (
              <EntryRows entries={data.items} projects={projects} />
            ) : (
              <div className="grid justify-items-center gap-2 px-5 py-12 text-center">
                <BookOpen className="mb-1 text-violet-400" />
                <h2>
                  {page > last
                    ? "No more entries"
                    : filtered
                      ? "No matching entries"
                      : "No work entries yet"}
                </h2>
                {page > last ? (
                  <Button
                    variant="outline"
                    onClick={() => update("page", String(last))}
                  >
                    Go to last page
                  </Button>
                ) : (
                  <p className="text-muted-foreground">
                    {filtered
                      ? "Change the date range or project to see more work."
                      : canLog
                        ? "Log your first task to start tracking your time."
                        : "Create a project to start logging work."}
                  </p>
                )}
              </div>
            )}
            {data.total > pageSize && page <= last && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3">
                <small aria-live="polite">
                  Page {page} of {last}
                </small>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => update("page", String(page - 1))}
                  >
                    <ChevronLeft />
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    disabled={page >= last}
                    onClick={() => update("page", String(page + 1))}
                  >
                    Next
                    <ChevronRight />
                  </Button>
                </div>
              </div>
            )}
          </section>
        )
      )}
    </>
  );
}

function DeleteEntry({
  entry,
  close,
  deleted,
}: {
  entry: Entry;
  close: () => void;
  deleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api(`/api/entries/${entry.id}`, { method: "DELETE" });
      toast.success("Entry deleted");
      deleted();
    } catch (err) {
      setError(entryError(err));
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) close();
      }}
    >
      <DialogContent showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>Delete entry?</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            “{entry.title}” will be permanently deleted. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-red-500">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={close}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={busy} onClick={remove}>
            {busy ? "Deleting…" : "Confirm deletion"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function EntryDetails({ entry, project }: { entry: Entry; project?: Project }) {
  const { owner } = useAuth();
  const { search } = useLocation();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const date = (s: string) =>
    new Date(s).toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: owner?.timeZone,
    });
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="min-w-0 wrap-anywhere">{entry.title}</h1>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="h-9"
            onClick={() => setConfirm(true)}
          >
            <Trash2 />
            Delete
          </Button>
          <Button
            className="primary"
            onClick={() => navigate("/entries/" + entry.id + "/edit" + search)}
          >
            <Pencil />
            Edit entry
          </Button>
        </div>
      </div>
      <div className="entry-info">
        <section className="panel divide-y wrap-anywhere">
          <div className="space-y-2 p-5">
            <h2>Description</h2>
            <p className="whitespace-pre-wrap leading-relaxed">
              {entry.description}
            </p>
          </div>
          {(Object.keys(notes) as NoteKey[]).map(
            (key) =>
              entry[key] && (
                <div key={key} className="space-y-2 p-5">
                  <h2>{notes[key]}</h2>
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {entry[key]}
                  </p>
                </div>
              ),
          )}
          <div className="flex flex-wrap gap-x-5 gap-y-1 px-5 py-3">
            <small>Created {date(entry.createdAt)}</small>
            <small>Updated {date(entry.updatedAt)}</small>
          </div>
        </section>
        <section className="panel space-y-4 p-5">
          <div className="flex items-center gap-2">
            <Clock3 size={17} className="text-violet-400" />
            <strong className="font-mono text-lg font-medium">
              {duration(entry.minutesSpent)}
            </strong>
          </div>
          <dl className="space-y-3 wrap-anywhere [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:text-muted-foreground">
            <div>
              <dt>Project</dt>
              <dd>
                <Link
                  className="hover:underline"
                  to={"/projects/" + entry.projectId}
                >
                  {project?.name ?? "Unavailable project"}
                </Link>
              </dd>
            </div>
            <div>
              <dt>Work date</dt>
              <dd>
                {new Date(entry.workDate + "T12:00").toLocaleDateString(
                  "en-US",
                  { dateStyle: "long" },
                )}
              </dd>
            </div>
            <div>
              <dt>Task category</dt>
              <dd>
                {entry.category ? readable(entry.category) : "Uncategorized"}
              </dd>
            </div>
            <div>
              <dt>Technology tags</dt>
              <dd className="flex flex-wrap gap-1.5">
                {entry.tags.length
                  ? entry.tags.map((t) => (
                      <span key={t} className="tag-chip">
                        {t}
                      </span>
                    ))
                  : "None"}
              </dd>
            </div>
            <div>
              <dt>Sensitivity</dt>
              <dd className="flex items-center gap-1.5">
                <LockKeyhole size={14} />
                {readable(entry.sensitivity)}
              </dd>
            </div>
          </dl>
        </section>
      </div>
      {confirm && (
        <DeleteEntry
          entry={entry}
          close={() => setConfirm(false)}
          deleted={() => navigate("/entries" + search, { replace: true })}
        />
      )}
    </>
  );
}

export function EntryPage({
  projects,
  createProject,
}: Omit<Props, "revision">) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const edit = useMatch("/entries/:id/edit");
  const match = useMatch("/entries/:id");
  const id = edit?.params.id ?? match?.params.id;
  const creating = id === "new" && !edit;
  const { data, loading, error, retry } = useRead<Entry>(
    id && validId(id) ? `/api/entries/${id}` : null,
  );
  const list = "/entries" + search;
  const close = () => navigate(edit ? "/entries/" + id + search : list);
  const projectId = new URLSearchParams(search).get("projectId") ?? undefined;
  return (
    <>
      <Link
        to={list}
        className="flex w-fit items-center gap-2 text-[13px] text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={15} />
        Work entries
      </Link>
      {loading ? (
        <EntryLoading />
      ) : error ? (
        <EntryError error={error} retry={retry} />
      ) : !creating && !data ? (
        <p role="alert">Entry not found.</p>
      ) : creating || edit ? (
        <>
          <div>
            <h1>{creating ? "New entry" : "Edit entry"}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Use only permitted, non-confidential details.
            </p>
          </div>
          {creating && !projects.some((p) => p.status !== "Archived") ? (
            <div className="panel grid justify-items-center gap-3 p-8">
              <p>Create a project to start logging work.</p>
              <Button className="primary" onClick={createProject}>
                New project
              </Button>
            </div>
          ) : (
            <EntryForm
              key={id}
              projects={projects}
              projectId={projectId}
              entry={data}
              close={close}
              saved={(e) =>
                navigate("/entries/" + e.id + (creating ? "" : search), {
                  replace: true,
                })
              }
            />
          )}
        </>
      ) : (
        data && (
          <EntryDetails
            key={data.id}
            entry={data}
            project={projects.find((p) => p.id === data.projectId)}
          />
        )
      )}
    </>
  );
}
