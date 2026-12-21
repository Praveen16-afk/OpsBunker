import { lazy, Suspense, useEffect, useState } from "react";
import { useAuth } from "./auth/AuthContext";
import { Plus, CalendarDays, BookOpen, FolderKanban } from "lucide-react";
import { toast } from "sonner";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandEmpty,
} from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { Shell } from "./Shell";
import {
  EntryLoading,
  EntryError,
  EntryList,
  EntryPage,
  Recent,
} from "./Entries";
import { EntrySheet } from "./EntryForm";
import { loadEntries, useRead } from "./entryApi";
import { useMatch, useNavigate } from "react-router-dom";
import {
  clearFilters,
  ProjectList,
  ProjectDetails,
  ProjectsLoading,
  ProjectsError,
} from "./ProjectViews";
import { ProjectDialog } from "./ProjectDialog";
import { useProjects, type ProjectAction } from "./projects";

const Overview = lazy(() => import("./Charts"));

export default function Dashboard({
  dark,
  toggle,
}: {
  dark: boolean;
  toggle: () => void;
}) {
  const { owner } = useAuth();
  const firstName = owner?.email.split(/[.@_+-]/)[0] || "";
  const greeting =
    firstName && firstName.length <= 18
      ? ", " + firstName.charAt(0).toUpperCase() + firstName.slice(1)
      : "";
  const [revision, refresh] = useState(0);
  const { projects, loading, error, retry, updated } = useProjects();
  const [editor, edit] = useState<ProjectAction | null>(null);
  const [filters, changeFilters] = useState(clearFilters);
  const managing = useMatch("/projects/*");
  const id = useMatch("/projects/:projectId")?.params.projectId?.toLowerCase();
  const navigate = useNavigate();
  const canLog = projects.some((p) => p.status !== "Archived");
  const [sheet, setSheet] = useState(false);
  const [search, setSearch] = useState(false);
  const entryRoute = useMatch("/entries/*");
  const listing = useMatch("/entries");
  const history = useRead(
    !entryRoute || search ? "/api/entries" : null,
    revision,
    loadEntries,
  );
  const entries = history.data ?? [];
  const createProject = () => edit({ kind: "create" });
  const quick = () => {
    if (loading || error) return;
    if (canLog) setSheet(true);
    else edit({ kind: "create" });
  };
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !sheet &&
        !editor
      ) {
        event.preventDefault();
        setSearch((v) => !v);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [sheet, editor]);
  function dashboard(section: string) {
    if (section === "evidence") {
      toast.info("Evidence tracking is not available yet.");
      return;
    }
    if (managing || entryRoute) navigate("/dashboard");
    if (section === "activity")
      setTimeout(
        () => document.querySelector(".charts")?.scrollIntoView(),
        100,
      );
    else window.scrollTo(0, 0);
  }
  return (
    <Shell
      projects={projects}
      dark={dark}
      theme={toggle}
      quick={quick}
      search={() => setSearch(true)}
      filter={dashboard}
    >
      <main>
        {loading ? (
          <ProjectsLoading />
        ) : error ? (
          <ProjectsError message={error} retry={retry} />
        ) : listing ? (
          <EntryList
            projects={projects}
            createProject={createProject}
            revision={revision}
          />
        ) : entryRoute ? (
          <EntryPage
            key={entryRoute.pathname}
            projects={projects}
            createProject={createProject}
          />
        ) : history.loading ? (
          <EntryLoading />
        ) : history.error ? (
          <EntryError error={history.error} retry={history.retry} />
        ) : id ? (
          <ProjectDetails
            key={id}
            id={id}
            project={projects.find((p) => p.id === id)}
            entries={entries}
            open={edit}
            updated={updated}
            viewEntries={(projectId) =>
              navigate("/entries?projectId=" + projectId)
            }
          />
        ) : managing ? (
          <ProjectList
            projects={projects}
            entries={entries}
            open={edit}
            filters={filters}
            change={changeFilters}
          />
        ) : (
          <>
            <div className="welcome">
              <div>
                <h1>Welcome back{greeting}</h1>
                <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                  <CalendarDays size={15} />
                  {new Date().toLocaleDateString("en-US", {
                    timeZone: owner?.timeZone,
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
              </div>
              <Button onClick={quick} className="primary">
                <Plus />
                {canLog ? "Quick entry" : "New project"}
              </Button>
            </div>
            <Suspense fallback={<p role="status">Loading activity…</p>}>
              <Overview
                entries={entries}
                active={projects.filter((p) => p.status === "Active").length}
              />
            </Suspense>
            <Recent projects={projects} entries={entries} />
          </>
        )}
      </main>
      {editor && (
        <ProjectDialog
          action={editor}
          close={() => edit(null)}
          saved={(next) => {
            const previous =
              editor.kind === "create" ? undefined : editor.project.id;
            updated(next, previous);
            if (editor.kind === "create") changeFilters(clearFilters);
            if (!next && previous === id)
              navigate("/projects", { replace: true });
            edit(null);
          }}
        />
      )}
      {sheet && (
        <EntrySheet
          projects={projects}
          projectId={id}
          close={() => setSheet(false)}
          saved={() => {
            setSheet(false);
            refresh((n) => n + 1);
          }}
        />
      )}
      <CommandDialog
        open={search}
        onOpenChange={setSearch}
        title="Search workspace"
        className="max-h-[75dvh]"
      >
        <Command>
          <CommandInput placeholder="Search entries, projects or actions…" />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>
            <CommandGroup heading="Actions">
              <CommandItem
                onSelect={() => {
                  setSearch(false);
                  quick();
                }}
              >
                <Plus />
                {canLog ? "Quick entry" : "New project"}
              </CommandItem>
            </CommandGroup>
            <CommandGroup heading="Projects">
              {projects.map(({ name, id }) => (
                <CommandItem
                  key={id}
                  onSelect={() => {
                    setSearch(false);
                    navigate("/projects/" + id);
                  }}
                >
                  <FolderKanban />
                  {name}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="Entries">
              {history.loading && (
                <p className="px-3 py-2 text-xs">Loading entries…</p>
              )}
              {history.error && (
                <p className="px-3 py-2 text-xs">{history.error}</p>
              )}
              {entries.map((e) => (
                <CommandItem
                  value={e.title + " " + e.tags.join(" ") + " " + e.id}
                  key={e.id}
                  onSelect={() => {
                    setSearch(false);
                    navigate("/entries/" + e.id);
                  }}
                >
                  <BookOpen />
                  {e.title}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </CommandDialog>
    </Shell>
  );
}
