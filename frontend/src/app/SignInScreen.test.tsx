import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { madeUpPeople, mockApi, supabase } from "@/test/api";
import { SessionGate } from "./SessionGate";

/** The sign-in screen where the app shows it: in front of the app, until signed in. */
async function renderSignIn() {
  render(
    <SessionGate>
      <p>The app</p>
    </SessionGate>,
  );
  await screen.findByRole("heading", { level: 1, name: "Sign in" });
}

const signInButton = () => screen.getByRole("button", { name: /^Sign(ing)? in/ });

/** Fills both fields at once, as the browser's password manager would. */
async function fillIn(email: string, password: string) {
  await userEvent.click(screen.getByLabelText("Email"));
  await userEvent.paste(email);
  await userEvent.click(screen.getByLabelText("Password"));
  await userEvent.paste(password);
}

describe("SignInScreen with Supabase", () => {
  // Loading Supabase's client takes a moment the first time, which isn't any one test's doing.
  beforeAll(() => import("@supabase/auth-js"));

  it("signs in with the email and password", async () => {
    mockApi({ "GET /sign-in-settings": supabase.settings, [supabase.signIn]: supabase.signedIn() });
    await renderSignIn();
    expect(screen.getByText("Accountable")).toBeVisible();
    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "username");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "current-password");

    await fillIn("owner@example.com", "hunter22");
    await userEvent.click(signInButton());
    expect(await screen.findByText("The app")).toBeVisible();
  });

  it("says Wrong email or password, keeping the email and clearing the password", async () => {
    mockApi({
      "GET /sign-in-settings": supabase.settings,
      [supabase.signIn]: supabase.wrongPassword,
    });
    await renderSignIn();
    await fillIn("owner@example.com", "wrong");
    await userEvent.click(signInButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong email or password.");
    expect(screen.getByLabelText("Email")).toHaveValue("owner@example.com");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("says Couldn't sign in for any other failure", async () => {
    mockApi({
      "GET /sign-in-settings": supabase.settings,
      [supabase.signIn]: () => Response.json({ message: "Bad gateway" }, { status: 502 }),
    });
    await renderSignIn();
    await fillIn("owner@example.com", "hunter22");
    await userEvent.click(signInButton());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't sign in. Check your connection and try again.",
    );
    expect(screen.getByLabelText("Password")).toHaveValue("hunter22");
  });

  it("says Signing in… while it waits, and can't be sent twice", async () => {
    let answer: () => void = () => {};
    const calls = mockApi({
      "GET /sign-in-settings": supabase.settings,
      [supabase.signIn]: () =>
        new Promise<Response>(
          (resolve) => (answer = () => resolve(Response.json(supabase.signedIn()))),
        ),
    });
    await renderSignIn();
    await fillIn("owner@example.com", "hunter22");
    await userEvent.click(signInButton());

    expect(await screen.findByRole("button", { name: "Signing in…" })).toBeDisabled();
    await userEvent.click(signInButton());
    await userEvent.type(screen.getByLabelText("Password"), "{Enter}");
    answer();
    expect(await screen.findByText("The app")).toBeVisible();
    expect(calls.filter((c) => c.path.endsWith("grant_type=password"))).toHaveLength(1);
  });

  it("asks for the email and password before it sends anything", async () => {
    const calls = mockApi({ "GET /sign-in-settings": supabase.settings });
    await renderSignIn();
    await userEvent.click(signInButton());
    expect(await screen.findByText("Enter your email.")).toBeVisible();
    expect(screen.getByText("Enter your password.")).toBeVisible();
    expect(calls.map((c) => c.path)).toEqual(["/sign-in-settings"]);
  });
});

describe("SignInScreen with the local stand-in", () => {
  it("lists the made-up people and signs in as the one clicked", async () => {
    const calls = mockApi({ "POST /local/sign-in": { token: "sam" } });
    await renderSignIn();
    expect(
      screen.getByText(
        "This copy runs on this computer with made-up people. Choose who to sign in as.",
      ),
    ).toBeVisible();
    const people = screen.getAllByRole("listitem");
    expect(people.map((person) => person.textContent)).toEqual([
      "Priya Shahpriya@accountable.example",
      "Sam Okaforsam@accountable.example",
      "Lena Ortizlena@accountable.example",
      "jordan@accountable.example",
    ]);
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();

    await userEvent.click(within(people[1]).getByRole("button"));
    expect(await screen.findByText("The app")).toBeVisible();
    expect(calls).toContainEqual({
      method: "POST",
      path: "/local/sign-in",
      body: { person_id: madeUpPeople[1].id },
    });
  });

  it("says Couldn't sign in when the sign-in fails", async () => {
    mockApi({ "POST /local/sign-in": () => Response.json({}, { status: 500 }) });
    await renderSignIn();
    await userEvent.click(screen.getByRole("button", { name: /Priya Shah/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't sign in. Check your connection and try again.",
    );
    expect(screen.getByRole("button", { name: /Priya Shah/ })).toBeEnabled();
  });
});

describe("SignInScreen without the backend", () => {
  it("says it can't reach Accountable, and Try again reads the settings again", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await renderSignIn();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn't reach Accountable. Check that it's running, then try again.",
    );

    mockApi({});
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /Priya Shah/ })).toBeVisible();
  });
});
