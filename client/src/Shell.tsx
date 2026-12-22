import { useState, type ReactNode } from "react";
import { Link, useMatch } from "react-router-dom";
import {
  LogOut,
  PanelLeft,
  ChevronRight,
  Search,
  Moon,
  Sun,
  LayoutDashboard,
  BookOpen,
  FolderKanban,
  FileText,
  Settings,
  Paperclip,
  ChartNoAxesCombined,
  ChevronsUpDown,
  Keyboard,
  Plus,
  Menu,
} from "lucide-react";
import { useAuth } from "./auth/AuthContext";
import { BrandMark } from "./BrandMark";
import { projectColor, type Project } from "./projects";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

type Props = {
  children: ReactNode;
  search: () => void;
  quick: () => void;
  theme: () => void;
  dark: boolean;
  projects: Project[];
  filter: (n: string) => void;
};
export function Shell({
  children,
  search,
  quick,
  theme,
  dark,
  filter,
  projects,
}: Props) {
  const entries = useMatch("/entries/*");
  const reports = useMatch("/reports");
  const settings = useMatch("/settings");
  const entryPath = entries?.params["*"];
  const managing = useMatch("/projects/*");
  const id = useMatch("/projects/:projectId")?.params.projectId?.toLowerCase();
  const { owner, logout, signingOut } = useAuth();
  const email = owner?.email ?? "";
  const name = owner?.displayName || email;
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();
  const [compact, collapse] = useState(false);
  const [mobile, show] = useState(false);
  const toggle = () => collapse(!compact);
  function nav(action: () => void) {
    show(false);
    action();
  }
  const Theme = dark ? Sun : Moon;
  function sidebar(short: boolean) {
    return (
      <div className={"rail " + (short ? "short" : "")}>
        <Link
          to="/dashboard"
          aria-label="OpsBunker"
          className="brand"
          onClick={() => nav(() => filter("recent"))}
        >
          <BrandMark />
          {!short && "OpsBunker"}
        </Link>
        <nav>
          <p>Workspace</p>
          <Link
            className={
              managing || entries || reports || settings ? "" : "current"
            }
            to="/dashboard"
            title="Dashboard"
            onClick={() => nav(() => filter("recent"))}
          >
            <LayoutDashboard />
            Dashboard
          </Link>
          <Link
            to="/entries"
            className={entries ? "current" : ""}
            title="Work entries"
            onClick={() => show(false)}
          >
            <BookOpen />
            Work entries
          </Link>
          <Link
            to="/projects"
            className={managing ? "current" : ""}
            title="Projects"
            onClick={() => show(false)}
          >
            <FolderKanban />
            Projects
          </Link>
          <button
            title="Evidence"
            onClick={() => nav(() => filter("evidence"))}
          >
            <Paperclip />
            Evidence
          </button>
          <button
            title="Weekly activity"
            onClick={() => nav(() => filter("activity"))}
          >
            <ChartNoAxesCombined />
            Activity
          </button>
          <Link
            to="/reports"
            className={reports ? "current" : ""}
            title="Reports"
            onClick={() => show(false)}
          >
            <FileText />
            Reports
          </Link>
          <Link
            to="/settings"
            className={settings ? "current" : ""}
            title="Settings"
            onClick={() => show(false)}
          >
            <Settings />
            Settings
          </Link>
          {projects.some((p) => p.status !== "Archived") && (
            <p id="projects">Projects</p>
          )}
          {projects
            .filter((p) => p.status !== "Archived")
            .slice(0, 8)
            .map(({ id, name }) => (
              <Link
                key={id}
                to={"/projects/" + id}
                className="hover:bg-accent"
                title={name}
                onClick={() => show(false)}
              >
                <FolderKanban color={projectColor(id)} />
                {!short && <span className="truncate">{name}</span>}
              </Link>
            ))}
        </nav>
        <div className="mt-auto" />
        <button title="Command menu" onClick={() => nav(search)}>
          <Keyboard />
          Command menu
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger className="profile" aria-label="Profile menu">
            <span className="avatar shrink-0">{initials}</span>
            {!short && (
              <>
                <span className="text-left min-w-0">
                  <span className="block truncate" title={name}>
                    {name}
                  </span>
                  <small>Personal workspace</small>
                </span>
                <ChevronsUpDown className="ml-auto" />
              </>
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" className="w-56">
            <div className="px-2 py-2 break-all text-xs text-muted-foreground">
              {email}
            </div>
            <DropdownMenuItem onClick={quick}>
              <Plus />
              {projects.some((p) => p.status !== "Archived")
                ? "Quick entry"
                : "New project"}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={theme}>
              <Theme />
              {dark ? "Light" : "Dark"} theme
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={signingOut}
              onClick={() => void logout()}
            >
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }
  return (
    <div className={compact ? "workspace compact" : "workspace"}>
      {signingOut && (
        <div
          role="status"
          className="fixed inset-0 z-[100] grid place-items-center bg-background text-sm"
        >
          Signing out…
        </div>
      )}
      <aside>{sidebar(compact)}</aside>
      <Sheet open={mobile} onOpenChange={show}>
        <SheetContent side="left" className="w-64">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          {sidebar(false)}
        </SheetContent>
      </Sheet>
      <div className="min-w-0">
        <header>
          <button
            aria-label="Toggle sidebar"
            onClick={toggle}
            className="hidden lg:block"
          >
            <PanelLeft />
          </button>
          <button
            aria-label="Open navigation"
            className="lg:hidden"
            onClick={() => show(true)}
          >
            <Menu />
          </button>
          <div className="mx-1 h-4 border-l" />
          <Link
            to="/dashboard"
            className="hidden sm:block text-muted-foreground"
            onClick={() => filter("recent")}
          >
            Workspace
          </Link>
          <ChevronRight
            className="hidden sm:block text-muted-foreground"
            size={14}
          />
          {entries ? (
            entryPath ? (
              <>
                <Link
                  to="/entries"
                  className="shrink-0 text-muted-foreground hover:text-foreground"
                >
                  Work entries
                </Link>
                <ChevronRight
                  size={14}
                  className="shrink-0 text-muted-foreground"
                />
                <span className="min-w-0 truncate">
                  {entryPath === "new"
                    ? "New entry"
                    : entryPath.endsWith("/edit")
                      ? "Edit entry"
                      : "Details"}
                </span>
              </>
            ) : (
              "Work entries"
            )
          ) : id ? (
            <>
              <Link
                className="text-muted-foreground hover:text-foreground"
                to="/projects"
              >
                Projects
              </Link>
              <ChevronRight
                className="shrink-0 text-muted-foreground"
                size={14}
              />
              <span className="min-w-0 truncate">
                {projects.find((p) => p.id === id)?.name || "Details"}
              </span>
            </>
          ) : managing ? (
            "Projects"
          ) : reports ? (
            "Reports"
          ) : settings ? (
            "Settings"
          ) : (
            "Dashboard"
          )}
          <button
            className="search ml-auto"
            aria-label="Search"
            onClick={search}
          >
            <Search />
            <span className="hidden sm:block">Search…</span>
            <kbd className="hidden sm:block">Ctrl K</kbd>
          </button>
          <button aria-label="Switch theme" onClick={theme}>
            <Theme />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
