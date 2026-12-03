import { vi } from "vitest";

export type Call = { method: string; path: string; body: unknown };
type Reply = unknown | ((body: unknown) => unknown);

/**
 * Stubs fetch with a table of "METHOD /path" to reply. An object becomes JSON, undefined a 204,
 * and a Response is sent as it is. Anything not in the table gets a 404. Returns every call made.
 */
export function mockApi(routes: Record<string, Reply>): Call[] {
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
      const result = typeof reply === "function" ? (reply as (b: unknown) => unknown)(body) : reply;
      if (result instanceof Response) return result;
      if (result === undefined) return new Response(null, { status: 204 });
      return Response.json(result);
    }),
  );
  return calls;
}

export const writes = (calls: Call[]) => calls.filter((c) => c.method !== "GET");
