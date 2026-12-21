import {
  Clock3,
  Download,
  FileJson,
  FileText,
  LockKeyhole,
  SunMoon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "../auth/AuthContext";
import { defaultZone } from "../data";
import type { ExportSelection } from "./ExportDialog";

export function Settings({
  dark,
  toggle,
  openExport,
}: {
  dark: boolean;
  toggle: () => void;
  openExport: (selection: ExportSelection) => void;
}) {
  const { owner } = useAuth();
  return (
    <>
      <div className="welcome">
        <h1>Settings</h1>
      </div>
      <div className="grid max-w-3xl gap-5">
        <section className="panel divide-y">
          <div className="p-5">
            <h2>Workspace preferences</h2>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <span className="flex items-center gap-2">
              <Clock3 size={16} className="text-muted-foreground" />
              Time zone
            </span>
            <span className="text-muted-foreground">
              {owner?.timeZone || defaultZone}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <span className="flex items-center gap-2">
              <SunMoon size={16} className="text-muted-foreground" />
              Appearance
            </span>
            <Button variant="outline" onClick={toggle}>
              {dark ? "Use light theme" : "Use dark theme"}
            </Button>
          </div>
        </section>
        <section className="panel divide-y">
          <div className="p-5">
            <h2>Data export</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Choose a format, then narrow the dates or project if needed.
            </p>
          </div>
          {(
            [
              {
                format: "json",
                title: "Private backup",
                icon: FileJson,
                description:
                  "All workspace records and preferences, including private entries and evidence. Leave all filters clear for a full backup.",
              },
              {
                format: "md",
                title: "Professional report",
                icon: FileText,
                description:
                  "Markdown grouped by project and date. Only entries marked Shareable Sanitized are eligible.",
              },
            ] as const
          ).map(({ format, title, icon: Icon, description }) => (
            <div
              key={format}
              className="flex flex-wrap items-center gap-4 p-5 sm:flex-nowrap"
            >
              <div className="flex flex-1 basis-64 items-start gap-3">
                <span className="rounded-lg bg-primary/10 p-2 text-violet-600 dark:text-violet-400">
                  <Icon size={17} />
                </span>
                <div>
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                    {description}
                  </p>
                </div>
              </div>
              <Button variant="outline" onClick={() => openExport({ format })}>
                <Download />
                Export {format === "json" ? "JSON" : "Markdown"}
              </Button>
            </div>
          ))}
        </section>
        <p className="flex items-start gap-2 text-[13px] text-muted-foreground">
          <LockKeyhole size={15} className="mt-0.5 shrink-0" />
          Store backups in an encrypted location. Review your organization’s
          confidentiality policy before sharing any work report.
        </p>
      </div>
    </>
  );
}
