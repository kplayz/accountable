import { QueryClient } from "@tanstack/react-query";
import { accessToken, signInRefused } from "@/api/session";

/** An error from the API, with the message for each field when the server sent a 422. */
export class ApiError extends Error {
  status: number;
  fields: Record<string, string>;

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fields = fields;
  }
}

type Detail = { loc?: (string | number)[]; msg?: string };

function readError(status: number, data: unknown): ApiError {
  const detail = (data as { detail?: unknown } | null)?.detail;
  if (Array.isArray(detail)) {
    const fields: Record<string, string> = {};
    for (const item of detail as Detail[]) {
      const field = item.loc?.[item.loc.length - 1];
      if (typeof field === "string" && field !== "body" && item.msg && !fields[field]) {
        fields[field] = item.msg;
      }
    }
    const first = (detail as Detail[])[0]?.msg ?? "Check the form and try again.";
    return new ApiError(status, first, fields);
  }
  if (typeof detail === "string") return new ApiError(status, detail);
  return new ApiError(status, "Something went wrong. Try again.");
}

/**
 * JSON in and out of `/api`, with the sign-in's token. Throws ApiError for any status that isn't
 * a success. A 401 means the sign-in has ended, so it also shows the sign-in screen (3.5).
 */
export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const { method = "GET", body, signal } = options;
  let token: string | null;
  let response: Response;
  try {
    // In here, so when Supabase can't be reached to renew the token, the request fails as it does
    // offline, and the sign-in stays (2.8).
    token = await accessToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    response = await fetch(`/api${path}`, {
      method,
      signal,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, "Couldn't reach Accountable. Check that it's running, then try again.");
  }
  if (response.status === 401) void signInRefused(token);
  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) throw readError(response.status, data);
  return data as T;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
    mutations: { retry: false },
  },
});

/** Every change reloads every query once it's saved, so no screen shows stale data. */
export function reloadEverything() {
  return queryClient.invalidateQueries();
}
