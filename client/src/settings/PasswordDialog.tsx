import { useState, type FormEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { api, ApiError, errorMessage } from "../lib/api";

export function PasswordDialog({ close }: { close: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const currentPassword = String(fields.get("current"));
    const newPassword = String(fields.get("next"));
    if (!currentPassword.trim() || !newPassword.trim())
      return setError("Passwords cannot be blank.");
    if (newPassword !== fields.get("confirm"))
      return setError("New passwords do not match.");
    if (newPassword === currentPassword)
      return setError("Choose a different password.");
    setError("");
    setBusy(true);
    try {
      await api("/api/settings/password", {
        method: "POST",
        body: { currentPassword, newPassword },
      });
      toast.success("Password changed");
      close();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 400
          ? "Check your current password and the new password requirements."
          : err instanceof ApiError && err.status === 409
            ? "Your account changed. Try again."
            : errorMessage(err),
      );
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription>
            Use 6–128 characters. Changing your password signs you out of other
            sessions.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          {(
            [
              ["current", "Current password"],
              ["next", "New password"],
              ["confirm", "Confirm new password"],
            ] as const
          ).map(([name, label]) => (
            <div className="grid gap-2" key={name}>
              <Label htmlFor={name}>{label}</Label>
              <Input
                type="password"
                id={name}
                name={name}
                required
                disabled={busy}
                minLength={name === "current" ? 1 : 6}
                maxLength={128}
                autoComplete={
                  name === "current" ? "current-password" : "new-password"
                }
              />
            </div>
          ))}
          {error && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={close}
            >
              Cancel
            </Button>
            <Button type="submit" className="primary" disabled={busy}>
              {busy && <LoaderCircle className="animate-spin" />}Update password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
