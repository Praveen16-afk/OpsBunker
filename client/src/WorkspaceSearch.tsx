import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, FolderKanban, Plus, Search, RotateCw } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandEmpty,
} from "@/components/ui/command";
import { useRead, useSearchPending, type Page } from "./entryApi";
import type { Entry } from "./data";
import type { Project } from "./projects";

export function WorkspaceSearch({
  projects,
  close,
  quick,
  createProject,
  canLog,
}: {
  projects: Project[];
  close: () => void;
  quick: () => void;
  createProject: () => void;
  canLog: boolean;
}) {
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const q = text.trim();
  const pending = useSearchPending(q);
  const query = new URLSearchParams(q ? { q } : {});
  const { data, error, retry, loading } = useRead<Page<Entry>>(
    pending ? null : `/api/entries?pageSize=6&${query}`,
  );
  const matches = (label: string) =>
    label.toLocaleLowerCase().includes(q.toLocaleLowerCase());
  const found = projects.filter(
    (p) => matches(p.name) || matches(p.organizationAlias ?? ""),
  );
  const action = canLog ? "Quick entry" : "New project";
  function go(path: string) {
    close();
    navigate(path);
  }
  return (
    <CommandDialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
      title="Search workspace"
      description="Search your entries and projects. Use the arrow keys to select a result and Enter to open it."
      className="max-h-[75dvh]"
    >
      <Command shouldFilter={false} loop>
        <CommandInput
          placeholder="Search entries, projects or actions…"
          value={text}
          onValueChange={setText}
          maxLength={100}
        />
        <CommandList className="max-h-[min(50dvh,24rem)]">
          {!pending && !loading && !error && (
            <CommandEmpty>No results found.</CommandEmpty>
          )}
          {(matches(action) || matches("New project")) && (
            <CommandGroup heading="Actions">
              {matches(action) && (
                <CommandItem
                  value="quick"
                  onSelect={() => {
                    close();
                    quick();
                  }}
                >
                  <Plus />
                  {action}
                </CommandItem>
              )}
              {canLog && matches("New project") && (
                <CommandItem
                  value="new-project"
                  onSelect={() => {
                    close();
                    createProject();
                  }}
                >
                  <Plus />
                  New project
                </CommandItem>
              )}
            </CommandGroup>
          )}
          {(pending || loading) && (
            <p
              role="status"
              className="px-3 py-2 text-xs text-muted-foreground"
            >
              Searching entries…
            </p>
          )}
          {error && (
            <CommandItem value="retry" onSelect={retry}>
              <RotateCw />
              {error} Retry
            </CommandItem>
          )}
          {data && data.total > 0 && (
            <CommandGroup heading={q ? "Work entries" : "Recent entries"}>
              {data.items.map((entry) => (
                <CommandItem
                  key={entry.id}
                  value={"entry-" + entry.id}
                  onSelect={() => go("/entries/" + entry.id)}
                >
                  <BookOpen />
                  <span className="grid min-w-0">
                    <span className="truncate">{entry.title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {entry.workDate} ·{" "}
                      {projects.find((p) => p.id === entry.projectId)?.name}
                    </span>
                  </span>
                </CommandItem>
              ))}
              {data.total > data.items.length && (
                <CommandItem
                  value="all"
                  onSelect={() => go(q ? "/entries?" + query : "/entries")}
                >
                  <Search />
                  View all {data.total} entries
                </CommandItem>
              )}
            </CommandGroup>
          )}
          {found.length > 0 && (
            <CommandGroup heading="Projects">
              {found.map(({ name, id }) => (
                <CommandItem
                  key={id}
                  value={"project-" + id}
                  onSelect={() => go("/projects/" + id)}
                >
                  <FolderKanban />
                  <span className="truncate">{name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
