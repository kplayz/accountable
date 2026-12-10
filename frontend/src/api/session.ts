// AuthClient, which makes the client, is GoTrueClient under another name.
import type { GoTrueClient, isAuthRetryableFetchError } from "@supabase/auth-js";
import { useEffect, useSyncExternalStore } from "react";
import { api, queryClient } from "@/api/client";

export type MadeUpPerson = { id: string; name: string | null; email: string };

/** Which sign-in screen to show (3.12), from `GET /api/sign-in-settings`. */
export type SignInSettings =
  | { kind: "local"; people: MadeUpPerson[] }
  | { kind: "supabase"; url: string; publishable_key: string };

export type Session =
  | { status: "reading" }
  | { status: "unreachable" }
  | { status: "signed-out"; settings: SignInSettings }
  | { status: "signed-in" };

export type SignInOutcome = "signed-in" | "wrong-email-or-password" | "failed";

type SupabaseAuth = {
  client: GoTrueClient;
  /** auth-js's own test for an error that means Supabase couldn't be reached, not a refusal. */
  unreachable: typeof isAuthRetryableFetchError;
};

/** Where the local stand-in's sign-in is kept, as `{ "token" }`. Supabase's client keeps its own. */
export const SESSION_KEY = "accountable-session";

let session: Session = { status: "reading" };
let settings: SignInSettings | null = null;
let started = false;
// Made once a page, so React's StrictMode can't make a second one and set off its warning (Risk 13).
let supabase: Promise<SupabaseAuth> | null = null;
const listeners = new Set<() => void>();

function show(next: Session) {
  session = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Where the sign-in stands. The first use reads the settings and any saved sign-in. */
export function useSession(): Session {
  useEffect(() => {
    if (started) return;
    started = true;
    void readSavedSignIn();
  }, []);
  return useSyncExternalStore(subscribe, () => session);
}

/** Reads which sign-in to show, then whether this browser is already signed in. */
export async function readSavedSignIn() {
  show({ status: "reading" });
  let token: string | null;
  try {
    settings = await api<SignInSettings>("/sign-in-settings");
    token = await accessToken();
  } catch {
    // The backend couldn't be reached, or Supabase couldn't, to renew a saved sign-in. Either way
    // a saved sign-in stays saved, for Try again.
    show({ status: "unreachable" });
    return;
  }
  show(token ? { status: "signed-in" } : { status: "signed-out", settings });
}

// Loaded only when the backend says Supabase, so the stand-in never fetches it (Q1, Risk 14).
function supabaseAuth(url: string, publishableKey: string): Promise<SupabaseAuth> {
  supabase ??= import("@supabase/auth-js").then(
    ({ AuthClient, isAuthRetryableFetchError }) => {
      const client = new AuthClient({
        url: `${url}/auth/v1`,
        headers: { apikey: publishableKey },
        detectSessionInUrl: false,
      });
      // A renewal that Supabase refuses, or Sign out in another tab, ends the sign-in here too.
      client.onAuthStateChange((event) => {
        if (event === "SIGNED_OUT") showSignedOut();
      });
      return { client, unreachable: isAuthRetryableFetchError };
    },
    (error: unknown) => {
      // Offline, the file may not load. Forget the failure, so the next try loads it again.
      supabase = null;
      throw error;
    },
  );
  return supabase;
}

function standInToken(): string | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null");
    const token = (saved as { token?: unknown } | null)?.token;
    return typeof token === "string" ? token : null;
  } catch {
    return null;
  }
}

/**
 * The token to send to the API, or null when signed out. Supabase's is renewed as needed. Throws
 * when Supabase, or its client, can't be reached to renew it: that says nothing about whether the
 * sign-in has ended, so it stays saved until Supabase answers again (2.8).
 */
export async function accessToken(): Promise<string | null> {
  if (settings?.kind !== "supabase") return standInToken();
  const { client, unreachable } = await supabaseAuth(settings.url, settings.publishable_key);
  const { data, error } = await client.getSession();
  if (error && unreachable(error)) throw error;
  return data.session?.access_token ?? null;
}

/** Signs in with the local stand-in as one of the made-up people. */
export async function signInAs(personId: string): Promise<SignInOutcome> {
  try {
    const { token } = await api<{ token: string }>("/local/sign-in", {
      method: "POST",
      body: { person_id: personId },
    });
    localStorage.setItem(SESSION_KEY, JSON.stringify({ token }));
  } catch {
    return "failed";
  }
  show({ status: "signed-in" });
  return "signed-in";
}

/** Signs in with Supabase Auth. */
export async function signInWithPassword(email: string, password: string): Promise<SignInOutcome> {
  if (settings?.kind !== "supabase") return "failed";
  try {
    const { client } = await supabaseAuth(settings.url, settings.publishable_key);
    const { error } = await client.signInWithPassword({ email, password });
    if (error) return error.code === "invalid_credentials" ? "wrong-email-or-password" : "failed";
  } catch {
    return "failed";
  }
  show({ status: "signed-in" });
  return "signed-in";
}

// Nothing loaded for one person may be left for the next (2.8). The page goes first, so none of
// it asks for its data again once the cache is empty.
function showSignedOut() {
  if (settings) show({ status: "signed-out", settings });
  queryClient.clear();
}

/** Ends the sign-in in this browser, and with Supabase too, and shows the sign-in screen. */
export async function signOut() {
  showSignedOut();
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage that can't be written holds no sign-in to forget.
  }
  // `local` ends this browser's sign-in with Supabase, not the person's others.
  await (await supabase)?.client.signOut({ scope: "local" });
}

/**
 * The backend refused a request's token (Q9), so the sign-in has ended. A late answer for a token
 * that's already been replaced, by signing in again or a renewal, leaves the new one alone. So
 * does one that comes while Supabase can't be reached to renew it, when there's no telling.
 */
export async function signInRefused(token: string | null) {
  const current = await accessToken().catch(() => undefined);
  if (current === token) await signOut();
}

/** Back to how a page starts, for tests. The Supabase client stays, as it's made once a page. */
export function resetSession() {
  session = { status: "reading" };
  settings = null;
  started = false;
}
