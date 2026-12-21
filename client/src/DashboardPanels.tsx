import { Link } from "react-router-dom";
import { duration } from "./data";
import type { ProjectTime } from "./dashboardApi";
import { projectColor } from "./projects";

export function DashboardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      className="grid gap-4 animate-pulse"
    >
      <div className="metrics">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="panel metric">
            <div className="h-3 w-2/3 rounded bg-muted" />
            <div className="my-4 h-7 w-1/2 rounded bg-muted" />
            <div className="h-3 w-1/3 rounded bg-muted" />
          </div>
        ))}
      </div>
      <div className="charts">
        <div className="panel h-64" />
        <div className="panel h-64" />
      </div>
      <div className="panel h-36" />
    </div>
  );
}

export function ProjectDistribution({ projects }: { projects: ProjectTime[] }) {
  const total = projects.reduce((sum, p) => sum + p.minutes, 0);
  return (
    <section className="panel px-5 py-4" aria-label="Project time distribution">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2>Time by project</h2>
        <small>All time · {duration(total)}</small>
      </div>
      {!total ? (
        <p className="py-6 text-center text-muted-foreground">
          No project time logged yet.
        </p>
      ) : (
        <div className="mt-3 max-h-60 overflow-y-auto">
          {projects.map((p) => (
            <Link
              to={"/entries?projectId=" + p.projectId}
              key={p.projectId}
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1.5 rounded-md py-2 text-[13px] hover:text-primary sm:grid-cols-[minmax(0,1fr)_2fr_6rem_6rem]"
            >
              <span className="truncate" title={p.name}>
                {p.name}
              </span>
              <span className="col-span-3 row-start-2 h-1.5 overflow-hidden rounded bg-muted sm:col-span-1 sm:row-start-auto">
                <span
                  className="block h-full rounded"
                  style={{
                    backgroundColor: projectColor(p.projectId),
                    width: (p.minutes / total) * 100 + "%",
                  }}
                />
              </span>
              <small className="text-right">
                {p.entryCount} {p.entryCount === 1 ? "entry" : "entries"}
              </small>
              <span className="text-right font-mono">
                {duration(p.minutes)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
