import { lazy, Suspense, useEffect, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { LoaderCircle } from "lucide-react";
import { Toaster, toast } from "sonner";
import { errorMessage } from "./lib/api";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { Login } from "./auth/Login";
import { Button } from "@/components/ui/button";
import "@fontsource-variable/geist-mono";
import "./index.css";
import "./workspace.css";

const Dashboard = lazy(() => import("./Dashboard"));

function Loading({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 min-h-dvh text-sm text-muted-foreground"
    >
      <LoaderCircle className="animate-spin text-violet-400" size={18} />
      {message}
    </div>
  );
}

function SessionLoading() {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setWaiting(true), 5000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <Loading
      message={
        waiting
          ? "Connecting to OpsBunker… This can take a minute."
          : "Checking session…"
      }
    />
  );
}

function App() {
  const { pathname } = useLocation();
  const { owner, checking, unavailable, retry, savePreferences } = useAuth();
  const [localTheme, setLocalTheme] = useState(
    () => localStorage.theme || "dark",
  );
  const [systemDark, setSystemDark] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const theme = owner?.theme ?? localTheme;
  const dark = theme === "system" ? systemDark : theme !== "light";
  useLayoutEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setSystemDark(query.matches);
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  async function toggle() {
    const next = dark ? "light" : "dark";
    if (!owner) return setLocalTheme(next);
    try {
      await savePreferences({ ...owner, theme: next });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  }
  useLayoutEffect(() => {
    if (
      pathname.startsWith("/entries") ||
      pathname === "/reports" ||
      pathname === "/settings"
    )
      window.scrollTo(0, 0);
  }, [pathname]);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    if (!checking) {
      localStorage.theme = theme;
      setLocalTheme(theme);
    }
  }, [dark, theme, checking]);
  useLayoutEffect(() => {
    document.title =
      (checking
        ? "Checking session"
        : unavailable
          ? "Connection error"
          : owner
            ? pathname.startsWith("/entries")
              ? "Work entries"
              : pathname.startsWith("/projects")
                ? "Projects"
                : pathname === "/reports"
                  ? "Reports"
                  : pathname === "/settings"
                    ? "Settings"
                    : "Dashboard"
            : "Sign in") + " · OpsBunker";
  }, [owner, checking, unavailable, pathname]);

  if (checking) return <SessionLoading />;
  if (unavailable)
    return (
      <main className="min-h-dvh content-center justify-items-center text-center">
        <p role="alert">{unavailable}</p>
        <Button className="primary" onClick={retry}>
          Try again
        </Button>
      </main>
    );
  const home = owner ? "/dashboard" : "/login";
  return (
    <>
      <Suspense fallback={<Loading message="Opening workspace…" />}>
        <Routes>
          <Route
            path="/login"
            element={
              owner ? (
                <Navigate replace to="/dashboard" />
              ) : (
                <Login dark={dark} toggle={toggle} />
              )
            }
          />
          <Route
            element={
              owner ? (
                <Dashboard dark={dark} toggle={toggle} />
              ) : (
                <Navigate replace to="/login" />
              )
            }
          >
            <Route path="/dashboard" />
            <Route path="/reports" />
            <Route path="/settings" />
            <Route path="/entries" />
            <Route path="/entries/new" />
            <Route path="/entries/:entryId" />
            <Route path="/entries/:entryId/edit" />
            <Route path="/projects" />
            <Route path="/projects/:projectId" />
          </Route>
          <Route path="*" element={<Navigate replace to={home} />} />
        </Routes>
      </Suspense>
      <Toaster theme={dark ? "dark" : "light"} />
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <AuthProvider>
      <App />
    </AuthProvider>
  </BrowserRouter>,
);
