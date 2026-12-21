import { useState, type FormEvent } from "react";
import {
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  Moon,
  Sun,
} from "lucide-react";
import { BrandMark } from "@/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/api";
import { useAuth } from "./AuthContext";
import "./login.css";

function Contours() {
  return (
    <svg
      aria-hidden="true"
      className="contours"
      viewBox="0 0 1440 700"
      preserveAspectRatio="none"
    >
      {Array.from({ length: 34 }, (_, i) => (
        <path
          key={i}
          d={`M -30 ${200 + 10 * i} C 250 ${110 + 16 * i}, 222 ${610 - 4 * i}, 565 ${460 + 7 * i} S 917 ${10 + 12 * i}, 1130 ${310 + 9 * i} S 1320 ${520 - 10 * i}, 1470 ${210 + 7 * i}`}
        />
      ))}
    </svg>
  );
}

export function Login({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  const { login, expired } = useAuth();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [field, setField] = useState("");
  const Theme = dark ? Sun : Moon;
  const Reveal = visible ? EyeOff : Eye;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const email = form.elements.namedItem("email") as HTMLInputElement;
    const password = form.elements.namedItem("password") as HTMLInputElement;
    if (!email.validity.valid || !password.value.trim()) {
      const invalid = email.validity.valid ? password : email;
      setField(invalid.name);
      setError(
        invalid === email
          ? "Enter a valid email address."
          : "Enter your password.",
      );
      invalid.focus();
      return;
    }
    setError("");
    setField("");
    setBusy(true);
    try {
      await login(email.value.trim(), password.value);
    } catch (error) {
      setVisible(false);
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <Contours />
      <Button
        variant="ghost"
        size="icon"
        aria-label="Switch theme"
        onClick={toggle}
        className="absolute top-5 right-5 text-muted-foreground"
      >
        <Theme />
      </Button>
      <div className="login-inner">
        <div className="login-brand">
          <BrandMark size={34} />
          OpsBunker
        </div>
        <section className="login-card" aria-labelledby="welcome">
          <h1 id="welcome">Welcome back</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {expired
              ? "Your session expired. Sign in again."
              : "Sign in to your private workspace."}
          </p>
          <form
            noValidate
            onSubmit={submit}
            className="mt-7 grid gap-5"
            aria-busy={busy}
          >
            <div>
              <Label htmlFor="email">Email address</Label>
              <div className="login-input">
                <Mail />
                <Input
                  id="email"
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  placeholder="you@example.com"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={busy}
                  aria-invalid={field === "email"}
                  aria-describedby={
                    field === "email" ? "login-error" : undefined
                  }
                />
              </div>
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <div className="login-input">
                <LockKeyhole />
                <Input
                  id="password"
                  name="password"
                  type={visible ? "text" : "password"}
                  required
                  maxLength={128}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  disabled={busy}
                  aria-invalid={field === "password"}
                  aria-describedby={
                    field === "password" ? "login-error" : undefined
                  }
                />
                <button
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => setVisible((v) => !v)}
                  disabled={busy}
                >
                  <Reveal size={17} />
                </button>
              </div>
            </div>
            {error && (
              <p
                id="login-error"
                role="alert"
                className="text-sm text-red-700 dark:text-red-300"
              >
                {error}
              </p>
            )}
            <Button className="primary mt-1" type="submit" disabled={busy}>
              {busy ? (
                <>
                  <LoaderCircle className="animate-spin" />
                  Signing in…
                </>
              ) : (
                "Sign in"
              )}
            </Button>
          </form>
        </section>
      </div>
    </main>
  );
}
