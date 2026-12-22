import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError, errorMessage } from "./lib/api";
import { day } from "./data";
import { useAuth } from "./auth/AuthContext";
import {
  statusLabel,
  statuses,
  type Project,
  type ProjectAction,
} from "./projects";

const copy = {
  create: ["New project", "Create project"],
  edit: ["Edit project", "Save changes"],
  archive: ["Archive project?", "Confirm archive"],
  delete: ["Delete project?", "Confirm deletion"],
};

export function ProjectDialog({
  action,
  close,
  saved,
}: {
  action: ProjectAction;
  close: () => void;
  saved: (project: Project | null) => void;
}) {
  const p = action.kind === "create" ? undefined : action.project;
  const editing = action.kind === "edit" || action.kind === "create";
  const [title, confirm] = copy[action.kind];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { owner } = useAuth();
  const [start, setStart] = useState(
    () => p?.startDate ?? day(0, owner?.timeZone),
  );
  async function submit(form: HTMLFormElement) {
    if (busy) return;
    const method = (
      {
        create: "POST",
        edit: "PUT",
        archive: "PATCH",
        delete: "DELETE",
      } as const
    )[action.kind];
    const data = new FormData(form);
    const field = (name: string) => data.get(name)?.toString().trim();
    const body = editing
      ? {
          name: field("name"),
          description: field("description") || null,
          organizationAlias: field("alias") || null,
          startDate: start,
          endDate: field("end") || null,
          status: field("status"),
        }
      : undefined;
    setError("");
    setBusy(true);
    const path: `/api/${string}` = p
      ? `/api/projects/${p.id}${method === "PATCH" ? "/archive" : ""}`
      : "/api/projects";
    try {
      const result = await api<Project>(path, {
        method,
        body,
      });
      saved(method === "DELETE" ? null : result);
      toast.success(
        method === "DELETE"
          ? "Project deleted"
          : method === "PATCH"
            ? "Project archived"
            : p
              ? "Project updated"
              : "Project created",
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 409)
        setError(
          method === "DELETE"
            ? "This project has linked records. Archive it instead."
            : "That project name is already in use.",
        );
      else if (err instanceof ApiError && err.status === 404)
        setError("Project no longer exists. Reload to refresh the list.");
      else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent
        showCloseButton={!busy}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:max-w-md"
      >
        <DialogHeader className="pr-6">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {editing ? (
              "Use an alias and leave out confidential details."
            ) : (
              <>
                <strong className="text-foreground">{p?.name}</strong>
                {action.kind === "archive"
                  ? " will leave the sidebar and quick entry picker. You can restore it by editing its status."
                  : " will be permanently deleted. This cannot be undone."}
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(e.currentTarget);
          }}
          className="grid min-w-0 gap-4"
          aria-busy={busy}
        >
          {editing && (
            <fieldset
              className="grid min-w-0 gap-4 [&_label]:grid [&_label]:min-w-0"
              disabled={busy}
            >
              <Label>
                Project name
                <Input
                  autoFocus
                  name="name"
                  defaultValue={p?.name}
                  required
                  maxLength={120}
                  pattern=".*\S.*"
                  placeholder="Project name"
                />
              </Label>
              <Label>
                Description
                <Textarea
                  name="description"
                  placeholder="What are you working on?"
                  maxLength={2000}
                  defaultValue={p?.description ?? ""}
                />
              </Label>
              <Label>
                Organization alias
                <Input
                  name="alias"
                  placeholder="Optional"
                  maxLength={120}
                  defaultValue={p?.organizationAlias ?? ""}
                />
              </Label>
              <div className="grid min-[390px]:grid-cols-2 gap-3">
                <Label>
                  Start date
                  <Input
                    type="date"
                    min="0001-01-02"
                    max="9999-12-30"
                    required
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </Label>
                <Label>
                  End date
                  <Input
                    name="end"
                    type="date"
                    min={start}
                    max="9999-12-30"
                    defaultValue={p?.endDate ?? ""}
                  />
                </Label>
              </div>
              <Label>
                Status
                <select
                  className="h-9 rounded-lg border border-input px-2 font-normal"
                  name="status"
                  defaultValue={p?.status ?? "Active"}
                >
                  {statuses.map((s) => (
                    <option key={s} value={s}>
                      {statusLabel(s)}
                    </option>
                  ))}
                </select>
              </Label>
            </fieldset>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-2 border-t pt-4">
            <Button
              variant="outline"
              type="button"
              disabled={busy}
              onClick={close}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={busy}
              variant={action.kind === "delete" ? "destructive" : "default"}
              className={action.kind === "delete" ? "h-9" : "primary"}
            >
              {busy && <LoaderCircle className="animate-spin" />}
              {confirm}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
