import { vi } from "vitest";
import type { Me } from "@/api/me";

export type Call = { method: string; path: string; body: unknown };
type Reply = unknown | ((body: unknown) => unknown);

/** The made-up people of the sample data (3.8), as `/api/sign-in-settings` lists them. */
export const madeUpPeople = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Priya Shah",
    email: "priya@accountable.example",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Sam Okafor",
    email: "sam@accountable.example",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Lena Ortiz",
    email: "lena@accountable.example",
  },
  { id: "00000000-0000-4000-8000-000000000004", name: null, email: "jordan@accountable.example" },
];

/** Who the component tests are signed in as, and the today `/api/me` gives them. */
export const me: Me = { ...madeUpPeople[0], name: "Priya Shah", today: "2026-12-03" };

/** Answers every test gets unless it sets its own: signed in with the local stand-in. */
const defaultRoutes: Record<string, Reply> = {
  "GET /me": me,
  "GET /sign-in-settings": { kind: "local", people: madeUpPeople },
};

/**
 * Stubs fetch with a table of "METHOD /path" to reply, on top of the default answers above. An
 * object becomes JSON, undefined a 204, and a Response is sent as it is. A function is called with
 * the body, and can answer later with a promise. Anything not in the table gets a 404. Returns
 * every call made.
 */
export function mockApi(ownRoutes: Record<string, Reply>): Call[] {
  const routes = { ...defaultRoutes, ...ownRoutes };
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input).replace(/^\/api/, "");
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, path, body });
      const key = `${method} ${path}`;
      if (!(key in routes)) return Response.json({ detail: "Not found." }, { status: 404 });
      const reply = routes[key];
      const result = await (typeof reply === "function"
        ? (reply as (b: unknown) => unknown)(body)
        : reply);
      if (result instanceof Response) return result;
      if (result === undefined) return new Response(null, { status: 204 });
      return Response.json(result);
    }),
  );
  return calls;
}

export const writes = (calls: Call[]) => calls.filter((c) => c.method !== "GET");

const SUPABASE_URL = "https://project.supabase.example";

/**
 * A Supabase project for the tests, which never reach Supabase: mockApi answers its addresses in
 * full, such as `POST https://project.supabase.example/auth/v1/token?grant_type=password`.
 */
export const supabase = {
  url: SUPABASE_URL,
  settings: { kind: "supabase", url: SUPABASE_URL, publishable_key: "sb_publishable_test" },
  signIn: `POST ${SUPABASE_URL}/auth/v1/token?grant_type=password`,
  renew: `POST ${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,
  signOut: `POST ${SUPABASE_URL}/auth/v1/logout?scope=local`,

  /** Supabase's answer to a good email and password. */
  signedIn: () => ({
    access_token: "supabase-token",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: "refresh",
    user: { id: "a1b2c3", aud: "authenticated", email: "owner@example.com" },
  }),

  /** Supabase's answer to a wrong email or password, as its API sends it. */
  wrongPassword: () =>
    Response.json(
      { code: "invalid_credentials", message: "Invalid login credentials" },
      { status: 400, headers: { "X-Supabase-Api-Version": "2024-01-01" } },
    ),
} as const;
