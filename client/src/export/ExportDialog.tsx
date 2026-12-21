import { useEffect, useRef, useState } from "react";
import {
  Download,
  FileJson,
  FileText,
  LoaderCircle,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { ApiError, downloadExport, errorMessage } from "../lib/api";
import type { Project } from "../projects";

export type ExportSelection = {
  format: "md" | "json";
  from?: string;
  to?: string;
};

export function ExportDialog({
  initial,
  projects,
  close,
}: {
  initial: ExportSelection;
  projects: Project[];
  close: () => void;
}) {
  const [format, setFormat] = useState(initial.format);
  const [from, setFrom] = useState(initial.from ?? "");
  const [to, setTo] = useState(initial.to ?? "");
  const [project, setProject] = useState("");
  const [includeEvidence, setEvidence] = useState(false);
  const [confirmed, confirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const backup = format === "json",
    full = backup && !from && !to && !project;
  const invalid = from && to && from > to;
  const Icon = backup ? LockKeyhole : ShieldCheck;

  function reset() {
    confirm(false);
    setError("");
    setEvidence(false);
  }
  async function start() {
    if (pending || invalid || !confirmed) return;
    const filters = new URLSearchParams();
    if (from) filters.set("from", from);
    if (to) filters.set("to", to);
    if (project) filters.set("projectId", project);
    if (!backup && includeEvidence) filters.set("includeEvidence", "true");
    const request = new AbortController();
    controller.current = request;
    setPending(true);
    setError("");
    try {
      await downloadExport(format, filters, request.signal);
      toast.success("Download started");
      close();
    } catch (err) {
      if (request.signal.aborted) return;
      const code = err instanceof ApiError ? err.status : 0;
      setError(
        code === 422
          ? "Review the selected records for possible credentials, connection strings or unsafe evidence URLs."
          : code === 404
            ? "Project unavailable. Choose another project or reload the page."
            : code === 400
              ? "Check the dates and project selection."
              : errorMessage(err),
      );
      setPending(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[92dvh] min-w-0 gap-4 overflow-y-auto overflow-x-hidden sm:max-w-lg sm:p-6">
        <DialogHeader>
          <DialogTitle>Export data</DialogTitle>
          <DialogDescription>
            Choose what to download to this device.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid min-w-0 gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void start();
          }}
        >
          <fieldset disabled={pending} className="grid min-w-0 gap-3.5">
            <legend className="mb-2 text-[13px] font-medium">Format</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  {
                    key: "json",
                    title: "JSON",
                    hint: "Private data",
                    symbol: FileJson,
                  },
                  {
                    key: "md",
                    title: "Markdown",
                    hint: "Sanitized report",
                    symbol: FileText,
                  },
                ] as const
              ).map(({ key, title, hint, symbol: Symbol }) => (
                <label
                  key={key}
                  className="grid min-w-0 cursor-pointer gap-1 rounded-lg border bg-card p-3 has-checked:border-primary has-checked:bg-primary/5 has-focus-visible:ring-2 has-focus-visible:ring-primary"
                >
                  <span className="mb-1 flex items-center justify-between">
                    <Symbol
                      size={17}
                      className={
                        key === format
                          ? "text-violet-500"
                          : "text-muted-foreground"
                      }
                    />
                    <input
                      type="radio"
                      aria-label={title}
                      className="accent-primary"
                      name="format"
                      checked={format === key}
                      onChange={() => {
                        reset();
                        setFormat(key);
                      }}
                    />
                  </span>
                  <span className="font-medium">{title}</span>
                  <span className="text-xs text-muted-foreground">{hint}</span>
                </label>
              ))}
            </div>
            <div className="grid gap-2">
              <div className="flex items-center justify-between text-[13px] font-medium">
                Date range
                <button
                  type="button"
                  className="text-xs text-violet-700 hover:underline disabled:text-muted-foreground dark:text-violet-300"
                  disabled={!from && !to}
                  onClick={() => {
                    setFrom("");
                    setTo("");
                    reset();
                  }}
                >
                  All dates
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                {(["From", "To"] as const).map((key) => (
                  <Label
                    className="grid min-w-0 gap-1 text-xs text-muted-foreground"
                    key={key}
                  >
                    {key}
                    <Input
                      type="date"
                      min="0001-01-02"
                      max="9999-12-30"
                      className="min-w-0 px-1.5 text-[13px] text-foreground sm:px-2"
                      aria-label={key}
                      value={key === "From" ? from : to}
                      onChange={(e) => {
                        reset();
                        (key === "From" ? setFrom : setTo)(e.target.value);
                      }}
                    />
                  </Label>
                ))}
              </div>
              {invalid ? (
                <p
                  role="alert"
                  className="text-xs text-red-600 dark:text-red-400"
                >
                  End date must be on or after the start date.
                </p>
              ) : (
                <small>Leave either date blank for an open range.</small>
              )}
            </div>
            <Label className="grid min-w-0 gap-2 text-[13px]">
              Project
              <select
                aria-label="Project"
                value={project}
                className="h-9 w-full min-w-0 truncate rounded-lg border bg-card px-2 text-sm font-normal"
                onChange={(e) => {
                  reset();
                  setProject(e.target.value);
                }}
              >
                <option value="">All projects</option>
                {projects.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                    {p.status === "Archived" ? " (archived)" : ""}
                  </option>
                ))}
              </select>
            </Label>
            <div className="flex gap-2.5 rounded-lg border bg-muted/40 p-3 text-[13px] leading-relaxed">
              <Icon
                size={16}
                className="mt-0.5 shrink-0 text-muted-foreground"
              />
              <div>
                <p className="font-medium">
                  {full
                    ? "Full private backup"
                    : backup
                      ? "Filtered private export"
                      : "Sanitized professional report"}
                </p>
                <p className="mt-1 text-muted-foreground">
                  {backup
                    ? "Includes private entries, project details, tags, evidence references and preferences. The file is unencrypted. Keep it in secure storage."
                    : "Only entries marked Shareable Sanitized are included. Review project names, tags and recorded results before sharing."}
                </p>
              </div>
            </div>
            {!backup && (
              <label className="flex items-start gap-2.5 text-[13px] leading-relaxed">
                <input
                  type="checkbox"
                  className="mt-1 shrink-0 accent-primary"
                  checked={includeEvidence}
                  onChange={(e) => {
                    setEvidence(e.target.checked);
                    confirm(false);
                    setError("");
                  }}
                />
                I have permission to include evidence labels and reference IDs
                for these entries. Links and descriptions stay private.
              </label>
            )}
            <label className="flex items-start gap-2.5 text-[13px] leading-relaxed">
              <input
                type="checkbox"
                className="mt-1 shrink-0 accent-primary"
                checked={confirmed}
                onChange={(e) => confirm(e.target.checked)}
              />
              {backup
                ? "I understand this file contains private data."
                : "I’ll review this report before sharing it."}
            </label>
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <DialogFooter className="flex-row justify-end px-4 py-3 sm:-mx-6 sm:-mb-6 sm:px-6">
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button
              className="primary"
              type="submit"
              disabled={!!invalid || !confirmed || pending}
            >
              {pending ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <Download />
              )}
              {pending ? "Preparing…" : "Download"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
