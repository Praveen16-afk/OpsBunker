import { useState } from "react";
import { Copy, Download, FileText, LockKeyhole } from "lucide-react";
import type { ExportSelection } from "../export/ExportDialog";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "../auth/AuthContext";
import { day } from "../data";
import { useRead } from "../entryApi";
import {
  calendarPeriod,
  reportText,
  valid,
  type Period,
  type WorkReport,
} from "./report";
import { PeriodPicker } from "./PeriodPicker";
import { Breakdown, ReportMetrics, Results } from "./ReportContent";

function CopyReport({ report }: { report?: WorkReport }) {
  const [fallback, showFallback] = useState(false);
  async function copy() {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(reportText(report));
      toast.success("Report copied");
    } catch {
      showFallback(true);
    }
  }
  return (
    <>
      <Button variant="outline" disabled={!report?.entryCount} onClick={copy}>
        <Copy />
        Copy report
      </Button>
      {report && fallback && (
        <Dialog open={fallback} onOpenChange={showFallback}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Copy report manually</DialogTitle>
              <DialogDescription>
                Clipboard access is unavailable. Select and copy the text below.
                Review private details before sharing.
              </DialogDescription>
            </DialogHeader>
            <Textarea
              aria-label="Report text"
              className="max-h-[50dvh] text-sm"
              readOnly
              value={reportText(report)}
              onFocus={(e) => e.currentTarget.select()}
            />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

export default function Reports({
  revision,
  openExport,
}: {
  revision: number;
  openExport: (selection: ExportSelection) => void;
}) {
  const { owner } = useAuth();
  const today = day(0, owner?.timeZone);
  const [period, setPeriod] = useState<Period>(() =>
    calendarPeriod("Weekly", today),
  );
  const { from, to, mode } = period;
  const { data, loading, error, retry } = useRead<WorkReport>(
    !valid(period)
      ? null
      : mode === "Weekly"
        ? `/api/reports/weekly?startDate=${from}`
        : `/api/reports/summary?from=${from}&to=${to}`,
    revision,
  );

  return (
    <>
      <div className="welcome">
        <h1>Reports</h1>
        <div className="flex flex-wrap gap-2">
          <CopyReport report={data} />
          <Button
            className="primary"
            disabled={!valid(period)}
            onClick={() => openExport({ format: "md", from, to })}
          >
            <Download />
            Export
          </Button>
        </div>
      </div>
      <PeriodPicker today={today} period={period} onChange={setPeriod} />
      {!valid(period) ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          Choose both dates with the end on or after the start.
        </p>
      ) : loading ? (
        <div
          role="status"
          aria-label="Loading report"
          className="grid animate-pulse gap-4"
        >
          <div className="metrics">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="panel h-28" />
            ))}
          </div>
          <div className="panel h-52" />
        </div>
      ) : error ? (
        <div
          className="panel grid justify-items-center gap-3 p-8 text-center"
          role="alert"
        >
          <h2>Couldn’t load this report</h2>
          <p className="text-muted-foreground">{error}</p>
          <Button variant="outline" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : (
        data && (
          <>
            <ReportMetrics report={data} />
            {!data.entryCount ? (
              <section className="panel grid justify-items-center gap-2 px-4 py-12 text-center">
                <FileText size={22} className="mb-1 text-violet-400" />
                <h2>No work logged for this period</h2>
                <p className="text-muted-foreground">
                  Choose a different period or log a work entry.
                </p>
              </section>
            ) : (
              <>
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <LockKeyhole size={14} className="shrink-0" />
                  {data.privateEntryCount > 0
                    ? `Includes ${data.privateEntryCount} private ${data.privateEntryCount === 1 ? "entry" : "entries"}. `
                    : ""}
                  Copy report includes private notes and evidence counts. Use
                  Export for a sanitized Markdown report.
                </p>
                <Breakdown report={data} />
                <Results report={data} />
              </>
            )}
          </>
        )
      )}
    </>
  );
}
