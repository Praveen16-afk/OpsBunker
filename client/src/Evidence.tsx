import { useState, type FormEvent } from "react";
import { Paperclip, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { api, ApiError, errorMessage } from "./lib/api";
import { useRead, type Page } from "./entryApi";
import { useAuth } from "./auth/AuthContext";

const kinds = {
  Ticket: "Ticket",
  PullRequest: "Pull request",
  Commit: "Commit",
  Documentation: "Documentation",
  Feedback: "Personal feedback",
  General: "General reference",
};
type Reference = {
  id: string;
  type: keyof typeof kinds;
  label: string;
  url: string | null;
  externalReference: string | null;
  description: string | null;
  createdAt: string;
};

export function referenceFields(data: FormData) {
  const field = (key: string) => String(data.get(key) ?? "").trim();
  return {
    type: field("referenceType"),
    label: field("referenceLabel"),
    url: field("referenceUrl") || null,
    externalReference: field("externalReference") || null,
    description: field("referenceDescription") || null,
    permitted: data.has("permitted"),
  };
}

export function ReferenceFields() {
  return (
    <div className="grid min-w-0 gap-3 text-sm">
      <Label>
        Reference type
        <select name="referenceType">
          {Object.entries(kinds).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </Label>
      <Label>
        Reference label
        <Input
          name="referenceLabel"
          required
          maxLength={160}
          pattern=".*\S.*"
          placeholder="Release checklist"
        />
      </Label>
      <Label>
        URL (optional)
        <Input
          type="url"
          name="referenceUrl"
          maxLength={2048}
          placeholder="https://example.org/…"
        />
      </Label>
      <small>
        Use HTTPS without credentials, query strings or fragments. Links are
        stored as text.
      </small>
      <Label>
        External ID (optional)
        <Input name="externalReference" maxLength={256} />
      </Label>
      <Label>
        Reference notes (optional)
        <Textarea name="referenceDescription" maxLength={2000} />
      </Label>
      <label className="text-xs leading-relaxed">
        <span className="flex items-start gap-2">
          <input
            type="checkbox"
            name="permitted"
            className="mt-1 shrink-0 accent-primary"
            required
          />
          I have permission to store this reference. It contains no secrets or
          confidential material.
        </span>
      </label>
    </div>
  );
}

export function Evidence({ entryId }: { entryId: string }) {
  const { owner } = useAuth();
  const path = `/api/entries/${entryId}/evidence` as const;
  const [page, select] = useState(1);
  const [revision, refresh] = useState(0);
  const { data, loading, error, retry } = useRead<Page<Reference>>(
    `${path}?pageSize=10&page=${page}`,
    revision,
  );
  const [action, show] = useState<"add" | Reference | null>(null);
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !action) return;
    setBusy(true);
    setFailure("");
    try {
      if (action === "add") {
        await api(path, {
          method: "POST",
          body: referenceFields(new FormData(e.currentTarget)),
        });
        select(1);
        toast.success("Reference added");
      } else {
        await api(`${path}/${action.id}`, { method: "DELETE" });
        if (page > 1 && data?.items.length === 1) select(page - 1);
        toast.success("Reference removed");
      }
      refresh((n) => n + 1);
      show(null);
    } catch (err) {
      setFailure(
        err instanceof ApiError && err.status === 400
          ? "Check the reference, permission and HTTPS URL. Remove any credentials, query strings or fragments."
          : err instanceof ApiError && [404, 409].includes(err.status)
            ? "This entry or reference changed. Reload and try again."
            : errorMessage(err),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="panel px-4 sm:px-5 text-sm divide-y"
      aria-label="Evidence references"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 py-4">
        <h2 className="flex items-center gap-2">
          <Paperclip size={16} className="text-violet-500" />
          Evidence {data && <small>{data.total}</small>}
        </h2>
        <Button
          variant="outline"
          onClick={() => {
            setFailure("");
            show("add");
          }}
        >
          <Plus />
          Add reference
        </Button>
      </div>
      {loading && (
        <p className="py-4" role="status">
          Loading references…
        </p>
      )}
      {error && (
        <div className="py-4" role="alert">
          {error}{" "}
          <Button variant="outline" onClick={retry}>
            Retry
          </Button>
        </div>
      )}
      {data?.total === 0 && (
        <p className="py-4 text-muted-foreground">
          No references yet. Add only permitted, non-confidential evidence.
        </p>
      )}
      {data?.items.map((r) => (
        <div key={r.id} className="flex items-start gap-2 py-4">
          <div className="min-w-0 flex-1 space-y-1 wrap-anywhere">
            <p className="font-medium">{r.label}</p>
            <small>
              {kinds[r.type]}{" "}
              {r.externalReference && " · " + r.externalReference} ·{" "}
              {new Date(r.createdAt).toLocaleString("en-US", {
                timeZone: owner?.timeZone,
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </small>
            {r.url && (
              <p className="text-xs select-all font-mono text-muted-foreground">
                {r.url}
              </p>
            )}
            {r.description && (
              <p className="whitespace-pre-wrap">{r.description}</p>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={"Remove reference " + r.label}
            onClick={() => {
              setFailure("");
              show(r);
            }}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      {(page > 1 || (!!data && data.total > 10)) && (
        <div className="flex items-center gap-3 justify-end py-3">
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => select(page - 1)}
          >
            Previous
          </Button>
          Page {page}
          <Button
            variant="outline"
            disabled={!data || page * 10 >= data.total}
            onClick={() => select(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
      {action && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!busy && !open) show(null);
          }}
        >
          <DialogContent
            showCloseButton={!busy}
            className="max-h-[90dvh] overflow-y-auto"
          >
            <DialogHeader>
              <DialogTitle>
                {action === "add" ? "Add evidence" : "Remove reference?"}
              </DialogTitle>
              <DialogDescription className="wrap-anywhere">
                {action === "add"
                  ? "Record an approved reference. File uploads are disabled."
                  : "This will permanently remove “" +
                    action.label +
                    "” from this entry."}
              </DialogDescription>
            </DialogHeader>
            <form className="entry-form" onSubmit={submit}>
              {action === "add" && (
                <fieldset disabled={busy} className="min-w-0">
                  <ReferenceFields />
                </fieldset>
              )}
              {failure && (
                <p
                  className="text-sm text-red-600 dark:text-red-400"
                  role="alert"
                >
                  {failure}
                </p>
              )}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => show(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className={action === "add" ? "primary" : undefined}
                  variant={action === "add" ? "default" : "destructive"}
                  disabled={busy}
                >
                  {busy
                    ? "Saving…"
                    : action === "add"
                      ? "Save reference"
                      : "Remove reference"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
