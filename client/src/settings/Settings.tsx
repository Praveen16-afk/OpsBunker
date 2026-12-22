import { useState } from "react";
import {
  Download,
  FileJson,
  FileText,
  KeyRound,
  LockKeyhole,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth, type SettingsData } from "../auth/AuthContext";
import { useRead } from "../entryApi";
import type { ExportSelection } from "../export/ExportDialog";
import { PreferencesForm } from "./PreferencesForm";
import { PasswordDialog } from "./PasswordDialog";

export default function Settings({
  openExport,
}: {
  openExport: (selection: ExportSelection) => void;
}) {
  const { data, error, retry } = useRead<SettingsData>("/api/settings");
  const { logout, signingOut } = useAuth();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const heading =
    "flex items-center gap-2 [&>svg]:size-4 [&>svg]:text-violet-500 dark:[&>svg]:text-violet-400";
  return (
    <>
      <div className="welcome">
        <div>
          <h1>Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your profile, work schedule and account security.
          </p>
        </div>
      </div>
      <div className="grid max-w-5xl items-start gap-4 text-sm lg:grid-cols-[minmax(0,1.4fr)_minmax(18rem,1fr)]">
        {data ? (
          <PreferencesForm data={data} />
        ) : error ? (
          <div className="panel space-y-3 p-5">
            <p role="alert">{error}</p>
            <Button onClick={retry} variant="outline">
              Try again
            </Button>
          </div>
        ) : (
          <div
            role="status"
            aria-label="Loading preferences"
            className="panel animate-pulse space-y-5 p-5"
          >
            <div className="h-12 w-2/3 rounded-lg bg-muted" />
            <div className="h-9 rounded-lg bg-muted" />
            <div className="h-28 rounded-lg bg-muted" />
            <div className="h-40 rounded-lg bg-muted" />
          </div>
        )}
        <div className="grid min-w-0 gap-4">
          <section className="panel space-y-4 p-4 sm:p-5">
            <h2 className={heading}>
              <ShieldCheck />
              Security
            </h2>
            <div className="space-y-2">
              <Button
                variant="outline"
                className="w-full justify-start"
                onClick={() => setPasswordOpen(true)}
              >
                <KeyRound />
                Change password
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                disabled={signingOut}
                onClick={logout}
              >
                <LogOut />
                {signingOut ? "Signing out…" : "Sign out"}
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Signing out ends all active sessions for this account.
            </p>
          </section>
          <section className="panel divide-y px-4 sm:px-5">
            <h2 className={heading + " py-4"}>
              <Download />
              Data export
            </h2>
            <div className="space-y-2 py-4">
              <h3 className="font-medium">Private backup</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Includes private entries, evidence and preferences. Store the
                downloaded file encrypted.
              </p>
              <Button
                variant="outline"
                onClick={() => openExport({ format: "json" })}
              >
                <FileJson />
                Export JSON
              </Button>
            </div>
            <div className="space-y-2 py-4">
              <h3 className="font-medium">Professional report</h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Includes only entries marked Shareable Sanitized. Review the
                report before sharing.
              </p>
              <Button
                variant="outline"
                onClick={() => openExport({ format: "md" })}
              >
                <FileText />
                Export Markdown
              </Button>
            </div>
          </section>
          <section className="panel space-y-2 p-4 sm:p-5">
            <h2 className={heading}>
              <LockKeyhole />
              Privacy
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              New entries are private by default. Only the workspace owner can
              sign in. Save evidence links only when you have permission.
            </p>
          </section>
        </div>
      </div>
      {passwordOpen && <PasswordDialog close={() => setPasswordOpen(false)} />}
    </>
  );
}
