import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adjacent,
  calendarPeriod,
  periodLabel,
  valid,
  type Period,
} from "./report";

export function PeriodPicker({
  period,
  today,
  onChange,
}: {
  period: Period;
  today: string;
  onChange: (period: Period) => void;
}) {
  const previous = adjacent(period, -1),
    next = adjacent(period, 1);
  const current =
    period.mode === "Custom" ? null : calendarPeriod(period.mode, today);
  return (
    <section aria-label="Reporting period" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Report view"
          className="flex rounded-lg border bg-card p-1"
        >
          {(["Weekly", "Monthly", "Custom"] as const).map((mode) => (
            <Button
              key={mode}
              size="sm"
              variant="ghost"
              aria-pressed={period.mode === mode}
              className="rounded-md text-muted-foreground aria-pressed:bg-primary/15 aria-pressed:text-violet-700 dark:aria-pressed:text-violet-300"
              onClick={() => {
                if (mode !== period.mode)
                  onChange(
                    mode === "Custom"
                      ? { ...period, mode }
                      : calendarPeriod(mode, today),
                  );
              }}
            >
              {mode}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {current && current.from !== period.from && (
            <Button size="sm" variant="ghost" onClick={() => onChange(current)}>
              This {period.mode === "Weekly" ? "week" : "month"}
            </Button>
          )}
          <div className="flex min-w-0 items-center gap-1">
            <Button
              size="icon"
              variant="outline"
              aria-label="Previous period"
              disabled={!previous || !valid(previous)}
              onClick={() => previous && onChange(previous)}
            >
              <ChevronLeft />
            </Button>
            <span
              aria-live="polite"
              className="flex items-center gap-2 px-1 text-[13px] font-medium tabular-nums"
            >
              <CalendarDays size={15} className="text-muted-foreground" />
              {periodLabel(period)}
            </span>
            <Button
              size="icon"
              variant="outline"
              aria-label="Next period"
              disabled={!next || !valid(next)}
              onClick={() => next && onChange(next)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </div>
      {period.mode === "Custom" && (
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          {(["from", "to"] as const).map((key) => (
            <Label
              key={key}
              className="grid min-w-0 gap-2 text-xs text-muted-foreground"
            >
              {key === "from" ? "From" : "To"}
              <Input
                className="w-full min-w-0 bg-card px-2 text-foreground"
                type="date"
                min="0001-01-02"
                max="9999-12-30"
                value={period[key]}
                onChange={(e) => onChange({ ...period, [key]: e.target.value })}
              />
            </Label>
          ))}
        </div>
      )}
    </section>
  );
}
