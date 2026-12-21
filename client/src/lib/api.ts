export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly validation?: string,
  ) {
    super("Request failed (" + status + ")");
  }
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type RequestOptions = { method?: Method; body?: unknown; signal?: AbortSignal };

export const sessionExpired = "opsbunker:session-expired";
export const analyticsChanged = "opsbunker:analytics-changed";

export async function api<T = void>(
  path: `/api/${string}`,
  { method = "GET", body, signal }: RequestOptions = {},
): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (method !== "GET") {
    // Tokens are tied to the current identity. Never reuse one across sign-in or sign-out.
    const csrf = await api<{ requestToken: string }>("/api/auth/csrf", {
      signal,
    });
    if (!csrf?.requestToken) throw new ApiError(502);
    headers.set("X-CSRF-TOKEN", csrf.requestToken);
  }
  const timeout = AbortSignal.timeout(12000);
  const response = await fetch(path, {
    method,
    headers,
    mode: "same-origin",
    credentials: "same-origin",
    redirect: "error",
    cache: "no-store",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    if (
      response.status === 401 &&
      path !== "/api/auth/login" &&
      path !== "/api/auth/me"
    ) {
      window.dispatchEvent(new Event(sessionExpired));
    }
    if (response.status === 400 && path.startsWith("/api/entries")) {
      const problem = await response.json().catch(() => null);
      const errors = Object.values(problem?.errors ?? {}).flat();
      const message = errors.find(
        (e): e is string =>
          typeof e === "string" &&
          /^(Maximum length|Supply at most|Use nonblank|Use a finite|Use a valid)/.test(
            e,
          ),
      );
      throw new ApiError(400, message);
    }
    throw new ApiError(response.status);
  }
  if (
    method !== "GET" &&
    /^\/api\/(entries|projects|evidence)(\/|$)/.test(path)
  ) {
    window.dispatchEvent(new Event(analyticsChanged));
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 400:
        return "We couldn’t verify this request. Check your details and try again.";
      case 401:
        return "Invalid email or password.";
      case 403:
        return "You don’t have access to this workspace.";
      case 429:
        return "Too many requests. Wait a minute before trying again.";
    }
  }
  return "Can’t reach OpsBunker. Check your connection and try again.";
}
