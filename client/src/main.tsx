import { lazy, Suspense, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { LoaderCircle } from "lucide-react";
import { Toaster } from "sonner";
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

function App() {
  const { pathname } = useLocation();
  const [dark, setDark] = useState(localStorage.theme !== "light");
  const toggle = () => setDark((value) => !value);
  const { owner, checking, unavailable, retry } = useAuth();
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
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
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

  if (checking) return <Loading message="Checking session…" />;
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
