import { describe, expect, it, vi } from "vitest";
import { accessToken, SESSION_KEY } from "@/api/session";
import { mockApi } from "@/test/api";
import { signInForTest, testToken } from "@/test/render";
import { ApiError, api, queryClient, reloadEverything } from "./client";

describe("api", () => {
  it("returns the JSON the server sends", async () => {
    const calls = mockApi({ "GET /organizations": [{ id: 1, name: "Northwind Traders" }] });
    expect(await api("/organizations")).toEqual([{ id: 1, name: "Northwind Traders" }]);
    expect(calls).toEqual([{ method: "GET", path: "/organizations", body: undefined }]);
  });

  it("sends a body as JSON, with its content type", async () => {
    const calls = mockApi({ "POST /organizations": { id: 4, name: "Harbor Health" } });
    await api("/organizations", { method: "POST", body: { name: "Harbor Health" } });
    expect(calls).toEqual([
      { method: "POST", path: "/organizations", body: { name: "Harbor Health" } },
    ]);
    expect(fetch).toHaveBeenCalledWith(
      "/api/organizations",
      expect.objectContaining({
        headers: expect.objectContaining({ "Content-Type": "application/json" }),
      }),
    );
  });

  it("sends the sign-in's token with every request (3.12)", async () => {
    signInForTest();
    mockApi({ "GET /deals": [], "DELETE /deals/9": undefined });
    await api("/deals");
    await api("/deals/9", { method: "DELETE" });
    for (const [, init] of vi.mocked(fetch).mock.calls) {
      expect(init?.headers).toEqual(
        expect.objectContaining({ Authorization: `Bearer ${testToken}` }),
      );
    }
  });

  it("sends no token when signed out", async () => {
    mockApi({ "GET /sign-in-settings": { kind: "local", people: [] } });
    await api("/sign-in-settings");
    expect(vi.mocked(fetch).mock.calls[0][1]?.headers).toEqual({});
  });

  it("ends the sign-in when the backend refuses it with a 401", async () => {
    signInForTest();
    queryClient.setQueryData(["deals"], []);
    mockApi({ "GET /deals": Response.json({ detail: "Sign in to continue." }, { status: 401 }) });
    const error = await api("/deals").catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 401, message: "Sign in to continue." });
    await vi.waitFor(() => expect(localStorage.getItem(SESSION_KEY)).toBeNull());
    expect(await accessToken()).toBeNull();
    expect(queryClient.getQueryCache().getAll()).toEqual([]);
  });

  it("returns nothing for a 204", async () => {
    mockApi({ "DELETE /deals/9": undefined });
    expect(await api("/deals/9", { method: "DELETE" })).toBeUndefined();
  });

  it("throws the server's message when it sends one", async () => {
    mockApi({
      "GET /deals/9": Response.json({ detail: "This deal doesn't exist." }, { status: 404 }),
    });
    const error = await api("/deals/9").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, message: "This deal doesn't exist.", fields: {} });
  });

  it("puts a 422's messages on their fields, the first one for each, and leads with the first", async () => {
    mockApi({
      "POST /contacts": Response.json(
        {
          detail: [
            { loc: ["body", "name"], msg: "Enter a name." },
            { loc: ["body", "email"], msg: "Enter an email address like dana@example.com." },
            { loc: ["body", "name"], msg: "Use 200 characters or fewer." },
            { loc: ["body"], msg: "Send the contact as JSON." },
            { loc: ["body", "tags", 0], msg: "Not a field of its own." },
            { loc: ["body", "phone"] },
          ],
        },
        { status: 422 },
      ),
    });
    const error = await api("/contacts", { method: "POST", body: {} }).catch((e: unknown) => e);
    expect(error).toMatchObject({
      status: 422,
      message: "Enter a name.",
      fields: { name: "Enter a name.", email: "Enter an email address like dana@example.com." },
    });
  });

  it("asks to check the form when a 422 lists no messages", async () => {
    mockApi({ "POST /contacts": Response.json({ detail: [] }, { status: 422 }) });
    const error = await api("/contacts", { method: "POST", body: {} }).catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 422, message: "Check the form and try again." });
  });

  it("says something went wrong when the error isn't JSON", async () => {
    mockApi({ "GET /dashboard": new Response("Internal Server Error", { status: 500 }) });
    const error = await api("/dashboard").catch((e: unknown) => e);
    expect(error).toMatchObject({ status: 500, message: "Something went wrong. Try again." });
  });

  it("says Accountable can't be reached when the request doesn't get through", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const error = await api("/deals").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 0,
      message: "Couldn't reach Accountable. Check that it's running, then try again.",
    });
  });

  it("passes a cancelled request's error on as it is", async () => {
    const cancelled = new DOMException("The operation was aborted.", "AbortError");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(cancelled));
    const controller = new AbortController();
    controller.abort();
    await expect(api("/deals", { signal: controller.signal })).rejects.toBe(cancelled);
  });
});

describe("reloadEverything", () => {
  it("marks every query out of date", async () => {
    queryClient.setQueryData(["deals"], []);
    queryClient.setQueryData(["contact", 3], { id: 3 });
    await reloadEverything();
    expect(queryClient.getQueryState(["deals"])?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(["contact", 3])?.isInvalidated).toBe(true);
  });
});
