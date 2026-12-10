import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, queryClient } from "@/api/client";
import { madeUpPeople, mockApi, supabase } from "@/test/api";
import {
  accessToken,
  readSavedSignIn,
  SESSION_KEY,
  signInAs,
  signInRefused,
  signInWithPassword,
  signOut,
  useSession,
} from "./session";

// Counts how often Supabase's client is loaded, which the stand-in must never do (Risk 14).
const supabaseLoads = vi.hoisted(() => ({ count: 0 }));
vi.mock("@supabase/auth-js", async (importOriginal) => {
  supabaseLoads.count += 1;
  return importOriginal();
});

/** Starts the session as SessionGate does, and waits until it has read the saved sign-in. */
async function readSession() {
  const { result } = renderHook(() => useSession());
  await waitFor(() => expect(result.current.status).not.toBe("reading"));
  return result;
}

describe("the local stand-in", () => {
  // First in the file: once a test has loaded Supabase's client, it stays loaded.
  it("signs in with POST /local/sign-in, keeps the token and never loads Supabase's client", async () => {
    const calls = mockApi({ "POST /local/sign-in": { token: "stand-in-token" } });
    const session = await readSession();
    expect(session.current).toEqual({
      status: "signed-out",
      settings: { kind: "local", people: madeUpPeople },
    });

    expect(await signInAs(madeUpPeople[1].id)).toBe("signed-in");
    expect(calls).toContainEqual({
      method: "POST",
      path: "/local/sign-in",
      body: { person_id: madeUpPeople[1].id },
    });
    await waitFor(() => expect(session.current).toEqual({ status: "signed-in" }));
    expect(JSON.parse(localStorage.getItem(SESSION_KEY)!)).toEqual({ token: "stand-in-token" });
    expect(await accessToken()).toBe("stand-in-token");
    expect(supabaseLoads.count).toBe(0);
  });

  it("finds a saved sign-in, as after a refresh", async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: "saved" }));
    mockApi({});
    expect((await readSession()).current).toEqual({ status: "signed-in" });
  });

  it("counts a saved sign-in it can't read as signed out", async () => {
    localStorage.setItem(SESSION_KEY, "{not json");
    mockApi({});
    expect((await readSession()).current.status).toBe("signed-out");
    expect(await accessToken()).toBeNull();
  });

  it("says when the sign-in can't be made", async () => {
    mockApi({ "POST /local/sign-in": Response.json({}, { status: 500 }) });
    await readSession();
    expect(await signInAs(madeUpPeople[0].id)).toBe("failed");
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  });

  it("signs out: forgets the token, shows the sign-in screen and clears what was loaded", async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: "saved" }));
    mockApi({});
    const session = await readSession();
    queryClient.setQueryData(["deals"], []);

    await signOut();
    await waitFor(() => expect(session.current.status).toBe("signed-out"));
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(queryClient.getQueryCache().getAll()).toEqual([]);
  });
});

it("says so when it can't read which sign-in to show", async () => {
  mockApi({ "GET /sign-in-settings": Response.json({}, { status: 500 }) });
  expect((await readSession()).current).toEqual({ status: "unreachable" });
});

describe("a sign-in the backend refuses", () => {
  it("ends the sign-in", async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: "refused" }));
    mockApi({});
    const session = await readSession();
    await signInRefused("refused");
    await waitFor(() => expect(session.current.status).toBe("signed-out"));
    expect(await accessToken()).toBeNull();
  });

  it("leaves a newer sign-in alone when the refusal was for an old token", async () => {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token: "new" }));
    mockApi({});
    const session = await readSession();
    await signInRefused("old");
    expect(session.current.status).toBe("signed-in");
    expect(await accessToken()).toBe("new");
  });
});

describe("Supabase Auth", () => {
  it("signs in with the email and password, and sends Supabase's token from then on", async () => {
    const calls = mockApi({
      "GET /sign-in-settings": supabase.settings,
      [supabase.signIn]: supabase.signedIn(),
    });
    const session = await readSession();
    expect(session.current).toEqual({ status: "signed-out", settings: supabase.settings });

    expect(await signInWithPassword("owner@example.com", "hunter22")).toBe("signed-in");
    expect(calls).toContainEqual(
      expect.objectContaining({
        path: `${supabase.url}/auth/v1/token?grant_type=password`,
        body: expect.objectContaining({ email: "owner@example.com", password: "hunter22" }),
      }),
    );
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(supabase.url),
      expect.objectContaining({
        headers: expect.objectContaining({ apikey: supabase.settings.publishable_key }),
      }),
    );
    await waitFor(() => expect(session.current).toEqual({ status: "signed-in" }));
    expect(await accessToken()).toBe("supabase-token");
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(supabaseLoads.count).toBe(1);
  });

  it("tells a wrong email or password from any other failure", async () => {
    mockApi({
      "GET /sign-in-settings": supabase.settings,
      [supabase.signIn]: supabase.wrongPassword,
    });
    await readSession();
    expect(await signInWithPassword("owner@example.com", "wrong")).toBe("wrong-email-or-password");

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    expect(await signInWithPassword("owner@example.com", "hunter22")).toBe("failed");
  });

  it("signs out with Supabase too, and clears what was loaded", async () => {
    const calls = mockApi({
      "GET /sign-in-settings": supabase.settings,
      [supabase.signIn]: supabase.signedIn(),
      [supabase.signOut]: undefined,
    });
    const session = await readSession();
    await signInWithPassword("owner@example.com", "hunter22");
    queryClient.setQueryData(["deals"], []);

    await signOut();
    await waitFor(() => expect(session.current.status).toBe("signed-out"));
    expect(calls.map((c) => `${c.method} ${c.path}`)).toContain(supabase.signOut);
    expect(await accessToken()).toBeNull();
    expect(queryClient.getQueryCache().getAll()).toEqual([]);
  });

  describe("while Supabase can't be reached to renew the sign-in", () => {
    afterEach(() => vi.useRealTimers());

    /** Signs in, then moves the clock past the token's hour, with Supabase out of reach. */
    async function signInThenLoseSupabase() {
      mockApi({
        "GET /sign-in-settings": supabase.settings,
        [supabase.signIn]: supabase.signedIn(),
      });
      const session = await readSession();
      await signInWithPassword("owner@example.com", "hunter22");
      await waitFor(() => expect(session.current.status).toBe("signed-in"));
      vi.useFakeTimers({ now: Date.now() + 90 * 60_000 });
      const calls = mockApi({
        "GET /sign-in-settings": supabase.settings,
        "GET /deals": Response.json({ detail: "Sign in to continue." }, { status: 401 }),
        [supabase.renew]: () => Promise.reject(new TypeError("Failed to fetch")),
      });
      return { session, calls };
    }

    /** Supabase answers again, once auth-js's minute of not retrying a failed renewal is up. */
    async function supabaseIsBack() {
      mockApi({
        "GET /sign-in-settings": supabase.settings,
        "GET /deals": [],
        [supabase.renew]: { ...supabase.signedIn(), access_token: "renewed-token" },
      });
      await vi.advanceTimersByTimeAsync(60_000);
    }

    it("a request fails as it does offline, and the sign-in carries on once Supabase answers", async () => {
      const { session, calls } = await signInThenLoseSupabase();
      const request = api("/deals").catch((error: unknown) => error);
      await vi.advanceTimersByTimeAsync(30_000); // auth-js tries to renew for up to 30 seconds
      expect(await request).toMatchObject({ status: 0 });
      expect(calls.map((c) => c.path)).not.toContain("/deals"); // never sent without its token
      expect(session.current.status).toBe("signed-in");

      await supabaseIsBack();
      expect(await api("/deals")).toEqual([]);
      expect(await accessToken()).toBe("renewed-token");
    });

    it("a page loaded meanwhile says it can't reach Accountable, and Try again carries on", async () => {
      const { session } = await signInThenLoseSupabase();
      await act(async () => {
        const reload = readSavedSignIn();
        await vi.advanceTimersByTimeAsync(30_000);
        await reload;
      });
      expect(session.current).toEqual({ status: "unreachable" });

      await supabaseIsBack();
      await act(() => readSavedSignIn());
      expect(session.current).toEqual({ status: "signed-in" });
    });
  });
});
