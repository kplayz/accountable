import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { queryClient, reloadEverything } from "@/api/client";
import { mockApi } from "@/test/api";
import { deal } from "@/test/records";
import { renderRoutes, signInForTest } from "@/test/render";

const signInHeading = () => screen.findByRole("heading", { level: 1, name: "Sign in" });
const dealRoutes = { "GET /deals/9": deal(), "GET /deals/9/timeline": [] };

describe("SessionGate", () => {
  it("shows only the page background while it reads a saved sign-in", async () => {
    let answer: (settings: Response) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))),
    );
    const { container } = renderRoutes("/deals/9");
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith("/api/sign-in-settings", expect.anything()),
    );
    expect(container).toBeEmptyDOMElement();

    answer(Response.json({ kind: "local", people: [] }));
    expect(await signInHeading()).toBeInTheDocument();
  });

  it.each(["/", "/deals/9", "/reports/2026"])(
    "shows the sign-in screen at %s when signed out, with no sidebar",
    async (address) => {
      mockApi(dealRoutes);
      renderRoutes(address);
      expect(await signInHeading()).toBeInTheDocument();
      expect(screen.queryByRole("navigation", { name: "Sections" })).not.toBeInTheDocument();
    },
  );

  it("shows the page that was asked for once signed in", async () => {
    mockApi({ ...dealRoutes, "POST /local/sign-in": { token: "priya" } });
    renderRoutes("/deals/9");
    await userEvent.click(await screen.findByRole("button", { name: /Priya Shah/ }));
    expect(await screen.findByRole("heading", { level: 1, name: "Website rebuild" })).toBeVisible();
  });

  it("goes back to the sign-in screen when a request is refused, leaving nothing loaded", async () => {
    signInForTest();
    let signedIn = true;
    const refusedUnlessSignedIn = (reply: unknown) => () =>
      signedIn ? reply : Response.json({ detail: "Sign in to continue." }, { status: 401 });
    mockApi({
      "GET /deals/9": refusedUnlessSignedIn(deal()),
      "GET /deals/9/timeline": refusedUnlessSignedIn([]),
    });
    renderRoutes("/deals/9");
    expect(await screen.findByRole("heading", { level: 1, name: "Website rebuild" })).toBeVisible();

    signedIn = false;
    await reloadEverything();
    expect(await signInHeading()).toBeInTheDocument();
    expect(screen.queryByText("Website rebuild")).not.toBeInTheDocument();
    await waitFor(() => expect(queryClient.getQueryCache().getAll()).toEqual([]));
  });
});
