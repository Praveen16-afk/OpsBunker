import { useState, type FormEvent } from "react";
import {
  Check,
  ChevronDown,
  Globe2,
  LoaderCircle,
  Monitor,
  Moon,
  Sun,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useAuth,
  type SettingsData,
  type Preferences,
} from "../auth/AuthContext";
import { ApiError, errorMessage } from "../lib/api";
import { defaultZone } from "../data";

const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const themes = [
  ["dark", "Dark", Moon],
  ["light", "Light", Sun],
  ["system", "System", Monitor],
] as const;
const zones = [
  defaultZone,
  "UTC",
  ...Intl.supportedValuesOf("timeZone").filter(
    (z) => ![defaultZone, "Asia/Calcutta", "UTC"].includes(z),
  ),
];

function Preview({ light }: { light: boolean }) {
  return (
    <div
      className={`flex h-14 w-full gap-2 px-2 pt-2 ${light ? "bg-zinc-100 text-zinc-600" : "bg-[#101014] text-zinc-300"}`}
    >
      <div className="w-1/4 space-y-1 border-r border-current/15 pr-1.5">
        <div className="mb-2 size-2 rounded-sm bg-violet-500" />
        <div className="h-1 rounded bg-current/25" />
        <div className="h-1 w-2/3 rounded bg-current/20" />
      </div>
      <div className="flex-1 space-y-1.5">
        <div className="h-1 w-3/5 rounded bg-current/50" />
        <div className="flex gap-1">
          <div className="h-3 flex-1 rounded-sm bg-violet-500/40" />
          <div className="flex-1 rounded-sm bg-current/10" />
        </div>
        <div className="h-1 rounded bg-current/20" />
        <div className="h-1 w-4/5 rounded bg-current/20" />
      </div>
    </div>
  );
}

export function PreferencesForm({ data }: { data: SettingsData }) {
  const { owner, savePreferences } = useAuth();
  const [changes, setChanges] = useState<Partial<Preferences>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const base =
    owner && Date.parse(owner.updatedAt) >= Date.parse(data.updatedAt)
      ? owner
      : data;
  const form = { ...base, ...changes };
  const { displayName, theme, workingDays, timeZone } = form;
  const dirty =
    displayName !== base.displayName ||
    theme !== base.theme ||
    timeZone !== base.timeZone ||
    workingDays.join() !== base.workingDays.join();
  const valid = displayName.trim() && workingDays.length > 0;
  function change(values: Partial<Preferences>) {
    setChanges({ ...changes, ...values });
    setError("");
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || !dirty || busy) return;
    setBusy(true);
    try {
      await savePreferences(form);
      setChanges({});
      toast.success("Settings saved");
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 409
          ? "Settings changed in another tab. Reload to review them."
          : err instanceof ApiError && err.status === 400
            ? "Check your display name, time zone and working days."
            : errorMessage(err),
      );
    } finally {
      setBusy(false);
    }
  }
  const selected =
    "border-violet-500 bg-violet-500/10 text-violet-700 dark:text-violet-300";
  return (
    <form onSubmit={submit} className="min-w-0" aria-busy={busy}>
      <fieldset disabled={busy} className="panel min-w-0 divide-y">
        <section className="space-y-4 p-4 sm:p-5">
          <h2>Profile</h2>
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="grid size-11 shrink-0 place-items-center rounded-full bg-violet-500/15 text-lg font-semibold text-violet-700 dark:text-violet-300"
            >
              {Array.from(base.displayName)[0]?.toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-medium" title={data.email}>
                {data.email}
              </p>
              <small>
                Owner · Joined{" "}
                {new Date(data.accountCreatedAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  timeZone: base.timeZone,
                })}
              </small>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="display-name">Display name</Label>
            <Input
              id="display-name"
              required
              autoComplete="nickname"
              maxLength={80}
              value={displayName}
              onChange={(e) => change({ displayName: e.target.value })}
            />
            {!displayName.trim() && (
              <small role="alert">Enter a display name.</small>
            )}
          </div>
        </section>
        <section className="space-y-3 p-4 sm:p-5">
          <h2>Appearance</h2>
          <div
            className="grid grid-cols-3 gap-2 sm:gap-3"
            role="group"
            aria-label="Theme"
          >
            {themes.map(([value, label, Icon]) => (
              <button
                type="button"
                key={value}
                aria-pressed={theme === value}
                onClick={() => change({ theme: value })}
                className={`overflow-hidden rounded-lg border text-left transition-colors ${theme === value ? selected : "text-muted-foreground hover:border-violet-400/60"}`}
              >
                <div aria-hidden className="relative">
                  <Preview light={value === "light"} />
                  {value === "system" && (
                    <div className="absolute inset-0 [clip-path:polygon(62%_0,100%_0,100%_100%,38%_100%)]">
                      <Preview light />
                    </div>
                  )}
                </div>
                <span className="flex items-center justify-center gap-1.5 border-t px-1 py-2 text-xs font-medium sm:justify-start sm:px-3">
                  <Icon className="hidden size-3.5 sm:block" />
                  {label}
                  {theme === value && <Check className="size-3.5 sm:ml-auto" />}
                </span>
              </button>
            ))}
          </div>
        </section>
        <section className="space-y-4 p-4 sm:p-5">
          <h2>Work schedule</h2>
          <div className="grid gap-2">
            <Label htmlFor="zone">Time zone</Label>
            <div className="relative flex items-center">
              <Globe2 className="pointer-events-none absolute left-3 size-4 text-muted-foreground" />
              <select
                className="h-9 w-full min-w-0 appearance-none truncate rounded-lg border border-input bg-card px-9 text-sm dark:bg-zinc-900"
                id="zone"
                value={timeZone}
                onChange={(e) => change({ timeZone: e.target.value })}
              >
                {!zones.includes(timeZone) && <option>{timeZone}</option>}
                {zones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 size-4 text-muted-foreground" />
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Working days</Label>
              <small>{workingDays.length} per week</small>
            </div>
            <div
              className="grid grid-cols-7 gap-1 sm:gap-2"
              role="group"
              aria-label="Working days"
            >
              {days.map((name, i) => {
                const day = i + 1,
                  active = workingDays.includes(day);
                return (
                  <Button
                    key={name}
                    type="button"
                    variant="outline"
                    aria-label={name}
                    aria-pressed={active}
                    className={`min-w-0 px-0 text-xs ${active ? selected + " hover:bg-violet-500/20 dark:border-violet-500/60 dark:bg-violet-500/15" : "text-muted-foreground"}`}
                    onClick={() =>
                      change({
                        workingDays: active
                          ? workingDays.filter((d) => d !== day)
                          : [...workingDays, day].sort(),
                      })
                    }
                  >
                    <span className="sm:hidden">{name.slice(0, 1)}</span>
                    <span className="hidden sm:inline">{name.slice(0, 3)}</span>
                  </Button>
                );
              })}
            </div>
            {workingDays.length ? (
              <small>
                Entries on other days still count toward your totals.
              </small>
            ) : (
              <small role="alert">Choose at least one working day.</small>
            )}
          </div>
        </section>
        <div className="flex flex-wrap items-center justify-end gap-2 p-4">
          {error && (
            <p
              role="alert"
              className="basis-full text-sm text-red-600 dark:text-red-400"
            >
              {error}
            </p>
          )}
          {dirty && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setChanges({});
                setError("");
              }}
            >
              Discard
            </Button>
          )}
          <Button className="primary" type="submit" disabled={!dirty || !valid}>
            {busy && <LoaderCircle className="animate-spin" />}Save changes
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
