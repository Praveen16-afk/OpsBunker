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

async function request(
  path: `/api/${string}`,
  { method = "GET", body, signal }: RequestOptions = {},
  download?: "md" | "json",
): Promise<Response> {
  const headers = new Headers({
    Accept:
      download === "md"
        ? "text/markdown, application/problem+json"
        : "application/json",
  });
  if (download === "json") {
    headers.set(
      "X-OpsBunker-Theme",
      document.documentElement.classList.contains("dark") ? "dark" : "light",
    );
  }
  if (body !== undefined) headers.set("Content-Type", "application/json");
  if (method !== "GET") {
    // Tokens are tied to the current identity. Never reuse one across sign-in or sign-out.
    const csrf = await api<{ requestToken: string }>("/api/auth/csrf", {
      signal,
    });
    if (!csrf?.requestToken) throw new ApiError(502);
    headers.set("X-CSRF-TOKEN", csrf.requestToken);
  }
  // A sleeping free-tier service can take a minute to answer the first session probe.
  const wakeup =
    import.meta.env.PROD &&
    method === "GET" &&
    (path === "/api/auth/me" || path === "/api/auth/csrf");
  const timeout = AbortSignal.timeout(
    download ? 120000 : wakeup ? 90000 : 12000,
  );
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const send = () =>
    fetch(path, {
      method,
      headers,
      mode: "same-origin",
      credentials: "same-origin",
      redirect: "error",
      cache: "no-store",
      signal: requestSignal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  let response = await send();
  // Retry a transient gateway response once, within the same deadline. Never replay writes.
  if (wakeup && [502, 503, 504].includes(response.status)) {
    await response.body?.cancel();
    await new Promise((resolve) => window.setTimeout(resolve, 1500));
    requestSignal.throwIfAborted();
    response = await send();
  }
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
          /^(Maximum length|Supply at most|Use nonblank|Use a finite|Use a valid|Use only permitted references)/.test(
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
  return response;
}

export async function api<T = void>(
  path: `/api/${string}`,
  options?: RequestOptions,
): Promise<T> {
  const response = await request(path, options);
  if (response.status === 204) return undefined as T;
  return response.json();
}

export async function downloadExport(
  format: "json" | "md",
  filters: URLSearchParams,
  signal: AbortSignal,
) {
  const response = await request(
    `/api/export?format=${format}${filters.size ? "&" + filters : ""}`,
    { signal },
    format,
  );
  const mime = format === "json" ? "application/json" : "text/markdown";
  const name = response.headers
    .get("Content-Disposition")
    ?.match(/filename="?([a-zA-Z0-9.-]+)"?(?:;|$)/i)?.[1];
  if (
    response.headers.get("Content-Type")?.split(";")[0] !== mime ||
    !name ||
    !/^opsbunker-(?:private-(?:backup|filtered)|report)-\d{8}-\d{6}Z\.(?:json|md)$/.test(
      name,
    ) ||
    !name.endsWith("." + format)
  )
    throw new ApiError(502);
  const blob = await response.blob();
  signal.throwIfAborted();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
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
      case 502:
      case 503:
      case 504:
        return "OpsBunker is temporarily unavailable. Please try again shortly.";
    }
  }
  return "Can’t reach OpsBunker. Check your connection and try again.";
}
