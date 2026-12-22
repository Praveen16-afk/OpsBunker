import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, ApiError, errorMessage, sessionExpired } from "@/lib/api";
import { toast } from "sonner";

export type Theme = "dark" | "light" | "system";
export type Preferences = {
  displayName: string;
  timeZone: string;
  workingDays: number[];
  theme: Theme;
  updatedAt: string;
};
export type SettingsData = Preferences & {
  userId: string;
  email: string;
  accountCreatedAt: string;
};
type Owner = Preferences & { id: string; email: string };
type Auth = {
  owner: Owner | null;
  checking: boolean;
  unavailable: string;
  expired: boolean;
  signingOut: boolean;
  retry: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  savePreferences: (preferences: Preferences) => Promise<void>;
};
const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("AuthProvider is missing");
  return auth;
}

async function currentOwner(signal?: AbortSignal) {
  const owner = await api<Owner>("/api/auth/me", { signal });
  if (!owner?.id || !owner.email) throw new ApiError(502);
  return owner;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [owner, setOwner] = useState<Owner | null>(null);
  const [checking, setChecking] = useState(true);
  const [unavailable, setUnavailable] = useState("");
  const [expired, setExpired] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);

  const clear = useCallback((timeout: boolean) => {
    pending.current?.abort();
    setOwner(null);
    setExpired(timeout);
    setUnavailable("");
    setChecking(false);
    toast.dismiss();
  }, []);

  const check = useCallback(
    async (initial: boolean) => {
      pending.current?.abort();
      const controller = new AbortController();
      pending.current = controller;
      if (initial) setChecking(true);
      try {
        const user = await currentOwner(controller.signal);
        if (!controller.signal.aborted) {
          setOwner(user);
          setExpired(false);
          setUnavailable("");
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) clear(!initial);
        else setUnavailable(errorMessage(error));
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    },
    [clear],
  );

  useEffect(() => {
    void check(true);
    const expire = () => clear(true);
    window.addEventListener(sessionExpired, expire);
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel("opsbunker-session");
      channel.current.onmessage = (event) => {
        if (event.data === "logout") clear(false);
      };
    }
    return () => {
      pending.current?.abort();
      window.removeEventListener(sessionExpired, expire);
      channel.current?.close();
    };
  }, [check, clear]);

  useEffect(() => {
    if (!owner || signingOut || unavailable) return;
    // A background heartbeat would keep the sliding session alive indefinitely.
    const recheck = () => void check(false);
    const timer = window.setTimeout(recheck, 30 * 60 * 1000);
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) recheck();
    };
    window.addEventListener("focus", recheck);
    window.addEventListener("pageshow", restored);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", recheck);
      window.removeEventListener("pageshow", restored);
    };
  }, [owner, signingOut, unavailable, check]);

  async function login(email: string, password: string) {
    await api<Owner>("/api/auth/login", {
      method: "POST",
      body: { email, password },
    });
    // Confirm the browser accepted the HttpOnly cookie before showing private UI.
    try {
      setOwner(await currentOwner());
      setExpired(false);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401)
        throw new ApiError(400);
      throw error;
    }
  }

  async function logout() {
    if (signingOut) return;
    pending.current?.abort();
    setSigningOut(true);
    try {
      await api("/api/auth/logout", { method: "POST" });
      clear(false);
      channel.current?.postMessage("logout");
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 401)) {
        toast.error("Couldn’t confirm sign out. " + errorMessage(error));
        await check(false);
      }
    } finally {
      setSigningOut(false);
    }
  }

  async function savePreferences({
    displayName,
    theme,
    timeZone,
    workingDays,
    updatedAt,
  }: Preferences) {
    const saved = await api<SettingsData>("/api/settings", {
      method: "PUT",
      body: { displayName, theme, timeZone, workingDays, updatedAt },
    });
    pending.current?.abort();
    setOwner((current) =>
      current?.id === saved.userId ? { ...saved, id: saved.userId } : current,
    );
  }

  return (
    <AuthContext.Provider
      value={{
        owner,
        checking,
        unavailable,
        expired,
        signingOut,
        login,
        logout,
        savePreferences,
        retry: () => void check(!owner),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
