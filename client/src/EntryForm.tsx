import { useId, useState, type FormEvent } from "react";
import {
  ChevronDown,
  LoaderCircle,
  LockKeyhole,
  Plus,
  X,
  Tags,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { api } from "./lib/api";
import { ReferenceFields, referenceFields } from "./Evidence";
import { useAuth } from "./auth/AuthContext";
import {
  categories,
  notes,
  readable,
  day,
  type Entry,
  type NoteKey,
} from "./data";
import { entryError, loadTags, useRead } from "./entryApi";
import type { Project } from "./projects";

const cleanTag = (s: string) => s.normalize().trim().replace(/\s+/g, " ");
function addTag(list: string[], name: string) {
  const clean = cleanTag(name);
  return !clean || list.some((t) => t.toUpperCase() === clean.toUpperCase())
    ? list
    : [...list, clean];
}

function TagPicker({
  tags,
  change,
  draft,
  type,
}: {
  tags: string[];
  change: (tags: string[]) => void;
  draft: string;
  type: (text: string) => void;
}) {
  const { data, loading, error, retry } = useRead("/api/tags", 0, loadTags);
  const [focused, focus] = useState(false);
  const inputId = useId();
  const search = cleanTag(draft).toUpperCase();
  const matches =
    data
      ?.filter(
        (t) =>
          t.name.toUpperCase().includes(search) &&
          !tags.some(
            (selected) => selected.toUpperCase() === t.name.toUpperCase(),
          ),
      )
      .slice(0, 6) ?? [];
  function choose(value: string) {
    change(addTag(tags, value));
    type("");
  }
  return (
    <div className="min-w-0 space-y-2">
      <Label htmlFor={inputId}>
        <Tags className="size-3.5 text-muted-foreground" />
        Technology tags
      </Label>
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <button
              key={t}
              type="button"
              aria-label={"Remove " + t}
              className="tag-chip hover:bg-primary/20"
              onClick={() => change(tags.filter((v) => v !== t))}
            >
              {t}
              <X className="size-3 shrink-0" />
            </button>
          ))}
        </div>
      )}
      <div
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) focus(false);
        }}
        onFocus={() => focus(true)}
      >
        <div className="flex gap-2">
          <Input
            id={inputId}
            autoComplete="off"
            placeholder="Find or add a technology"
            value={draft}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                choose(draft);
              }
              if (e.key === "Backspace" && !draft) change(tags.slice(0, -1));
            }}
          />
          <Button
            aria-label="Add tag"
            variant="outline"
            size="icon"
            type="button"
            disabled={!search}
            onClick={() => choose(draft)}
          >
            <Plus />
          </Button>
        </div>
        {focused && matches.length > 0 && (
          <div
            className="mt-2 flex flex-wrap gap-1.5"
            role="group"
            aria-label="Matching technologies"
          >
            {matches.map((t) => (
              <button
                type="button"
                key={t.id}
                className="rounded-md border px-2 py-1 text-xs wrap-anywhere hover:bg-accent"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(t.name)}
              >
                {t.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {loading ? (
        <small>Loading tags…</small>
      ) : error ? (
        <small role="alert">
          Couldn’t load suggestions.{" "}
          <button type="button" className="underline" onClick={retry}>
            Retry
          </button>
        </small>
      ) : (
        <small>Press Enter to add a tag.</small>
      )}
    </div>
  );
}

type FormProps = {
  projects: Project[];
  entry?: Entry;
  projectId?: string;
  close: () => void;
  saved: (entry: Entry) => void;
};

export function EntryForm({
  projects,
  entry,
  projectId,
  close,
  saved,
  quick = false,
  onBusy,
}: FormProps & { quick?: boolean; onBusy?: (value: boolean) => void }) {
  const { owner } = useAuth();
  const [workDate, setWorkDate] = useState(
    () => entry?.workDate ?? day(0, owner?.timeZone),
  );
  const offDay =
    workDate &&
    owner?.workingDays &&
    !owner.workingDays.includes(
      new Date(workDate + "T00:00Z").getUTCDay() || 7,
    );
  const [tags, setTags] = useState(entry?.tags ?? []);
  const [attach, setAttach] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sensitivity, setSensitivity] = useState<string>(
    entry?.sensitivity ?? "Private",
  );
  const available = projects.filter(
    (p) => p.status !== "Archived" || p.id === entry?.projectId,
  );
  const initialProject =
    entry?.projectId ??
    available.find((p) => p.id === projectId)?.id ??
    available.find((p) => p.status === "Active")?.id ??
    available[0]?.id;
  const initialTime = entry?.minutesSpent ?? 60;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const minutesSpent = Number(field("hours")) * 60 + Number(field("minutes"));
    if (!field("title") || !field("description")) {
      setError("Enter a task title and description.");
      return;
    }
    if (
      !Number.isInteger(minutesSpent) ||
      minutesSpent < 1 ||
      minutesSpent > 1440
    ) {
      setError("Enter a duration between 1 minute and 24 hours.");
      return;
    }
    const body = {
      title: field("title"),
      description: field("description"),
      projectId: field("projectId"),
      workDate: field("workDate"),
      minutesSpent,
      sensitivity,
      category: field("category") || null,
      tags: addTag(tags, draft),
      initialEvidence: attach ? referenceFields(data) : undefined,
      ...Object.fromEntries(
        Object.keys(notes).map((key) => [key, field(key) || null]),
      ),
    };
    setError("");
    setBusy(true);
    onBusy?.(true);
    try {
      const result = await api<Entry>(
        entry ? `/api/entries/${entry.id}` : "/api/entries",
        { method: entry ? "PUT" : "POST", body },
      );
      toast.success(entry ? "Entry updated" : "Entry saved");
      saved(result);
    } catch (err) {
      setError(entryError(err));
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  }
  return (
    <form
      className={quick ? "entry-form quick" : "entry-form"}
      aria-busy={busy}
      onSubmit={submit}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.requestSubmit();
        }
      }}
    >
      <fieldset disabled={busy} className="entry-fields min-w-0">
        <div className="grid min-w-0 content-start gap-4">
          <div className="entry-section">
            <Label>
              Task title
              <Input
                name="title"
                required
                autoFocus
                maxLength={160}
                defaultValue={entry?.title}
                placeholder="What did you work on?"
              />
            </Label>
            <Label>
              Project
              <select
                aria-label="Project"
                name="projectId"
                required
                defaultValue={initialProject}
              >
                {available.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.status === "Archived" ? " (archived)" : ""}
                  </option>
                ))}
              </select>
            </Label>
            <div className="entry-time">
              <Label>
                Work date
                <Input
                  name="workDate"
                  required
                  type="date"
                  min="0001-01-02"
                  max="9999-12-30"
                  value={workDate}
                  onChange={(event) => setWorkDate(event.target.value)}
                />
              </Label>
              <Label>
                Hours
                <Input
                  name="hours"
                  type="number"
                  min={0}
                  max={24}
                  step={1}
                  required
                  inputMode="numeric"
                  defaultValue={Math.floor(initialTime / 60)}
                />
              </Label>
              <Label>
                Minutes
                <Input
                  name="minutes"
                  type="number"
                  min={0}
                  max={59}
                  step={1}
                  required
                  inputMode="numeric"
                  defaultValue={initialTime % 60}
                />
              </Label>
            </div>
            <small>
              {owner?.timeZone}
              {offDay &&
                " · Outside your working days. You can still log work."}
            </small>
            <Label>
              Description
              <Textarea
                name="description"
                required
                maxLength={5000}
                defaultValue={entry?.description}
                placeholder="Add a short summary"
                className={quick ? "min-h-16" : "min-h-28"}
              />
            </Label>
          </div>
        </div>
        <div className="entry-section">
          <Label>
            Task category
            <select
              aria-label="Task category"
              name="category"
              defaultValue={entry?.category ?? ""}
            >
              <option value="">Uncategorized</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {readable(c)}
                </option>
              ))}
            </select>
          </Label>
          <TagPicker
            tags={tags}
            change={setTags}
            draft={draft}
            type={setDraft}
          />
          <div className="space-y-2">
            <Label>
              Sensitivity
              <select
                aria-label="Sensitivity"
                name="sensitivity"
                value={sensitivity}
                onChange={(e) => setSensitivity(e.target.value)}
              >
                <option value="Private">Private</option>
                <option value="ShareableSanitized">Shareable sanitized</option>
              </select>
            </Label>
            <small className="flex items-start gap-1.5">
              <LockKeyhole size={13} className="mt-0.5 shrink-0" />
              {sensitivity === "Private"
                ? "Only you can access this entry."
                : "Classification only. This entry stays private."}
            </small>
          </div>
        </div>
        <div className="entry-notes">
          {!entry && (
            <div className="border-b py-3">
              <Button
                type="button"
                variant="ghost"
                className="w-full justify-between px-0"
                aria-expanded={attach}
                onClick={() => setAttach(!attach)}
              >
                {attach ? "Discard reference" : "Add evidence reference"}
                {attach ? <X /> : <Plus />}
              </Button>
              {attach && <ReferenceFields />}
            </div>
          )}
          {(Object.keys(notes) as NoteKey[]).map((key) => (
            <details key={key} open={!!entry?.[key]} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-3 text-sm font-medium">
                {notes[key]}
                <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <Textarea
                aria-label={notes[key]}
                name={key}
                defaultValue={entry?.[key] ?? ""}
                maxLength={key === "learnings" ? 4000 : 2000}
                className="mb-4"
              />
            </details>
          ))}
        </div>
      </fieldset>
      <div className="entry-actions">
        {error && (
          <p
            role="alert"
            className="mb-3 text-sm text-red-700 dark:text-red-400"
          >
            {error}
          </p>
        )}
        <div className="flex items-center justify-end gap-2">
          <span className="mr-auto hidden text-xs text-muted-foreground sm:block">
            <kbd>Ctrl ↵</kbd> Save
          </span>
          <Button
            variant="outline"
            type="button"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </Button>
          <Button className="primary" type="submit" disabled={busy}>
            {busy && <LoaderCircle className="animate-spin" />}
            {busy ? "Saving…" : entry ? "Save changes" : "Save entry"}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function EntrySheet(props: FormProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet
      open
      onOpenChange={(v) => {
        if (!v && !busy) props.close();
      }}
    >
      <SheetContent
        showCloseButton={!busy}
        className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md"
      >
        <SheetHeader className="px-5 pt-5 pb-4">
          <SheetTitle className="text-xl">Quick entry</SheetTitle>
          <SheetDescription>
            Use only permitted, non-confidential details.
          </SheetDescription>
        </SheetHeader>
        <EntryForm {...props} quick onBusy={setBusy} />
      </SheetContent>
    </Sheet>
  );
}
