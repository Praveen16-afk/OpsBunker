import { lazy, Suspense, useEffect, useState } from "react";
import { useAuth } from "./auth/AuthContext";
import { Plus, CalendarDays } from "lucide-react";
import { WorkspaceSearch } from "./WorkspaceSearch";
import { Button } from "@/components/ui/button";
import { Shell } from "./Shell";
import { EntryError, EntryList, EntryPage, Recent } from "./Entries";
import { EntrySheet } from "./EntryForm";
import { useAnalytics } from "./dashboardApi";
import { DashboardSkeleton, ProjectDistribution } from "./DashboardPanels";
import { duration } from "./data";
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
import { ExportDialog, type ExportSelection } from "./export/ExportDialog";
const Settings = lazy(() => import("./settings/Settings"));

const Overview = lazy(() => import("./Charts"));
const Reports = lazy(() => import("./reports/Reports"));

export default function Dashboard({
  dark,
  toggle,
}: {
  dark: boolean;
  toggle: () => void;
}) {
  const { owner } = useAuth();
  const firstName =
    owner?.displayName?.split(/\s+/)[0] ||
    owner?.email.split(/[.@_+-]/)[0] ||
    "";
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
  const reports = useMatch("/reports");
  const settings = useMatch("/settings");
  const [selection, openExport] = useState<ExportSelection | null>(null);
  const analytics = useAnalytics(
    entryRoute || reports || settings
      ? null
      : managing
        ? "projects"
        : "dashboard",
  );
  const { overview } = analytics;
  const data = overview.data;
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
        !selection &&
        !editor
      ) {
        event.preventDefault();
        setSearch((v) => !v);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [sheet, editor, selection]);
  function dashboard(section: string) {
    if (section === "evidence") {
      navigate("/entries?hasEvidence=true");
      return;
    }
    if (managing || entryRoute || reports || settings) navigate("/dashboard");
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
        {settings ? (
          <Suspense fallback={<p role="status">Loading settings…</p>}>
            <Settings openExport={openExport} />
          </Suspense>
        ) : loading ? (
          managing || entryRoute || reports ? (
            <ProjectsLoading />
          ) : (
            <DashboardSkeleton />
          )
        ) : error ? (
          <ProjectsError message={error} retry={retry} />
        ) : reports ? (
          <Suspense fallback={<p role="status">Loading reports…</p>}>
            <Reports
              key={owner?.timeZone + "/" + owner?.workingDays?.join()}
              revision={revision}
              openExport={openExport}
            />
          </Suspense>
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
        ) : overview.error ? (
          <EntryError error={overview.error} retry={overview.retry} />
        ) : !data ? (
          managing ? (
            <ProjectsLoading />
          ) : (
            <DashboardSkeleton />
          )
        ) : id ? (
          <ProjectDetails
            key={id}
            id={id}
            project={projects.find((p) => p.id === id)}
            distribution={data.projectDistribution}
            open={edit}
            updated={updated}
            viewEntries={(projectId) =>
              navigate("/entries?projectId=" + projectId)
            }
          />
        ) : managing ? (
          <ProjectList
            projects={projects}
            distribution={data.projectDistribution}
            open={edit}
            filters={filters}
            change={changeFilters}
          />
        ) : (
          <>
            <div className="welcome">
              <div className="contents sm:block">
                <h1>Welcome back{greeting}</h1>
                <div className="order-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground sm:mt-1">
                  <span className="flex w-full items-center gap-2 sm:w-auto">
                    <CalendarDays size={15} />
                    {new Date(data.today + "T12:00").toLocaleDateString(
                      "en-US",
                      {
                        weekday: "long",
                        month: "long",
                        day: "numeric",
                        year: "numeric",
                      },
                    )}
                  </span>
                  <span>
                    Today{" "}
                    <span className="font-mono text-foreground">
                      {duration(data.todayMinutes)}
                    </span>
                  </span>
                  <span>
                    This month{" "}
                    <span className="font-mono text-foreground">
                      {duration(data.monthMinutes)}
                    </span>
                  </span>
                </div>
              </div>
              <Button onClick={quick} className="primary">
                <Plus />
                {canLog ? "Quick entry" : "New project"}
              </Button>
            </div>
            <Suspense fallback={<DashboardSkeleton />}>
              <Overview data={data} analytics={analytics} />
              <Recent projects={projects} entries={data.recentEntries} />
              <ProjectDistribution projects={data.projectDistribution} />
            </Suspense>
          </>
        )}
      </main>
      {selection && (
        <ExportDialog
          initial={selection}
          projects={projects}
          close={() => openExport(null)}
        />
      )}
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
      {search && (
        <WorkspaceSearch
          projects={projects}
          close={() => setSearch(false)}
          canLog={canLog}
          quick={quick}
          createProject={createProject}
        />
      )}
    </Shell>
  );
}
