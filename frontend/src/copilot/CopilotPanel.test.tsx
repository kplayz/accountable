import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { signOut } from "@/api/session";
import { MAX_REQUESTS, TOO_MANY_STEPS } from "@/copilot/conversation";
import { NOT_SET_UP } from "@/copilot/CopilotPanel";
import { model, results, says, uses } from "@/test/copilot";
import { mockApi, writes } from "@/test/api";
import { deal } from "@/test/records";
import { renderRoutes, signInForTest } from "@/test/render";

const DEAL = {
  "GET /deals": [deal()],
  "GET /deals/9": deal(),
  "GET /contacts": [],
  "GET /organizations": [],
  "GET /organizations/1": { id: 1, name: "Northwind Traders", contacts: [], deals: [] },
  "GET /contacts/3": { id: 3, name: "Dana Reyes", status: "customer", main_contact_deals: [] },
};

type Replies = Parameters<typeof model>;

/** The app at the contacts page with the panel open, and a model that gives these replies. */
async function openPanel(replies: Replies = [], routes: Record<string, unknown> = {}) {
  const scripted = model(...replies);
  const calls = mockApi({ ...DEAL, ...scripted.routes, ...routes });
  const user = userEvent.setup({ delay: null });
  signInForTest();
  renderRoutes("/contacts");
  await user.click(await screen.findByRole("button", { name: "Copilot" }));
  const panel = () => screen.getByRole("complementary", { name: "Copilot" });
  const inPanel = () => within(panel());
  const box = () => inPanel().getByRole("textbox", { name: "Message" });
  const ask = (text: string) => user.type(box(), `${text}{Enter}`);
  const press = (name: string) => user.click(inPanel().getByRole("button", { name }));
  return { user, calls, sent: scripted.sent, inPanel, box, ask, press };
}

const MOVE = uses(["edit_deal", { id: 9, stage: "negotiation" }]);

describe("opening and closing", () => {
  it("opens with the cursor in the box, and Escape gives focus back to the button", async () => {
    const { user, box } = await openPanel();
    expect(box()).toHaveFocus();

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("complementary", { name: "Copilot" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copilot" })).toHaveFocus();
  });

  it("closes with Close, and with the button", async () => {
    const { user, press } = await openPanel();
    const button = screen.getByRole("button", { name: "Copilot" });
    expect(button).toHaveAttribute("aria-expanded", "true");

    await press("Close");
    expect(button).toHaveAttribute("aria-expanded", "false");

    await user.click(button);
    await user.click(button);
    expect(screen.queryByRole("complementary", { name: "Copilot" })).not.toBeInTheDocument();
  });

  it("offers two examples, which go into the box", async () => {
    const { press, box } = await openPanel();
    await press("Which deals are closing this month?");
    expect(box()).toHaveValue("Which deals are closing this month?");
  });

  it("says when it isn't set up, and turns the box off", async () => {
    const { inPanel, box } = await openPanel([], { "GET /copilot": { available: false } });
    expect(await inPanel().findByText(NOT_SET_UP)).toBeInTheDocument();
    expect(box()).toBeDisabled();
  });

  it("keeps the conversation across pages and while closed, until Clear", async () => {
    const { user, ask, press, inPanel } = await openPanel([says("Two deals.")]);
    await ask("How many deals?");
    await inPanel().findByText("Two deals.");

    await user.click(screen.getByRole("link", { name: "Deals" }));
    await press("Close");
    await user.click(screen.getByRole("button", { name: "Copilot" }));
    expect(inPanel().getByText("Two deals.")).toBeInTheDocument();

    await press("Clear");
    expect(inPanel().queryByText("Two deals.")).not.toBeInTheDocument();
  });

  it("forgets the conversation on signing out", async () => {
    const { user, ask, inPanel } = await openPanel([says("Two deals.")], {
      "POST /local/sign-in": { token: "another" },
    });
    await ask("How many deals?");
    await inPanel().findByText("Two deals.");

    await signOut();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Copilot" })).not.toBeInTheDocument(),
    );
    await user.click(await screen.findByRole("button", { name: /Priya Shah/ }));
    await user.click(await screen.findByRole("button", { name: "Copilot" }));

    expect(inPanel().queryByText("Two deals.")).not.toBeInTheDocument();
  });
});

describe("asking", () => {
  it("shows the tools used in order, then the answer", async () => {
    const { ask, inPanel, sent } = await openPanel([
      uses(["find_deals", {}], ["get_deal", { id: 9 }]),
      says("It's in Proposal."),
    ]);

    await ask("Where is the website rebuild?");

    await inPanel().findByText("It's in Proposal.");
    const log = inPanel().getByRole("log", { name: "Conversation" });
    expect(log.textContent).toMatch(
      /Looked up deals.*Read the deal Website rebuild.*It's in Proposal/,
    );
    expect(results(sent)).toHaveLength(2);
  });

  it("starts a new line with Shift+Enter, and sends nothing when the box is empty", async () => {
    const { user, box, sent } = await openPanel();
    await user.type(box(), "one{Shift>}{Enter}{/Shift}two");
    expect(box()).toHaveValue("one\ntwo");

    await user.clear(box());
    await user.type(box(), "{Enter}");
    expect(sent).toEqual([]);
  });

  it("shows an answer's HTML, links and images as written", async () => {
    const answer = "<b>bold</b> [link](http://x.example) ![i](http://x.example/i.png)";
    const { ask, inPanel } = await openPanel([says(answer)]);
    await ask("Hello");

    expect(await inPanel().findByText(answer)).toBeInTheDocument();
    expect(inPanel().queryByRole("link")).not.toBeInTheDocument();
    expect(inPanel().queryByRole("img")).not.toBeInTheDocument();
  });

  it("tells the model about a tool that doesn't exist, and bad arguments", async () => {
    const { ask, inPanel, sent, calls } = await openPanel([
      uses(["delete_deal", { id: 9 }], ["find_deals", "{not json"], ["add_deal", {}]),
      says("I can't do that."),
    ]);

    await ask("Delete the website rebuild");

    await inPanel().findByText("I can't do that.");
    expect(results(sent)).toEqual([
      "There's no tool called delete_deal. Nothing was done.",
      expect.stringContaining("It failed"),
      expect.stringContaining("nothing changed"),
    ]);
    expect(inPanel().getByText("Couldn't look up deals")).toBeInTheDocument();
    expect(inPanel().getByText("Couldn't prepare the change")).toBeInTheDocument();
    expect(writes(calls).map((c) => c.path)).toEqual(["/copilot/chat", "/copilot/chat"]);
  });

  it(`stops after ${MAX_REQUESTS} requests for one message`, async () => {
    const lookUp = uses(["find_deals", {}]);
    const { ask, inPanel, sent, box } = await openPanel(Array(MAX_REQUESTS).fill(lookUp));

    await ask("Loop");

    expect(await inPanel().findByText(TOO_MANY_STEPS)).toBeInTheDocument();
    expect(sent).toHaveLength(MAX_REQUESTS);
    expect(box()).toHaveValue("Loop");
  });

  it("says what went wrong and keeps what was typed", async () => {
    const refusal = Response.json({ detail: "OpenRouter didn't accept the key." }, { status: 502 });
    const { ask, press, inPanel, box, sent } = await openPanel([refusal, says("Fine now.")]);

    await ask("Hello");
    expect(await inPanel().findByText("OpenRouter didn't accept the key.")).toBeInTheDocument();
    expect(box()).toHaveValue("Hello");

    await press("Send");
    await inPanel().findByText("Fine now.");
    // The question isn't sent twice.
    expect(sent.at(-1)).toEqual([{ role: "user", content: "Hello" }]);
  });

  it("stops on Stop, and ignores the answer that comes after", async () => {
    let answer: (value: unknown) => void = () => {};
    const late = () => new Promise((resolve) => (answer = resolve));
    const { ask, press, inPanel } = await openPanel([late]);
    await ask("Slow one");
    expect(inPanel().getByText("Working…")).toBeInTheDocument();

    await press("Stop");
    answer(says("Too late."));

    expect(inPanel().queryByText("Working…")).not.toBeInTheDocument();
    expect(inPanel().getByRole("button", { name: "Send" })).toBeInTheDocument();
    await expect(inPanel().findByText("Too late.", {}, { timeout: 50 })).rejects.toThrow();
  });
});

describe("the confirm card", () => {
  it("sends nothing until Confirm, then saves once and says Done", async () => {
    const { ask, user, inPanel, calls, sent } = await openPanel([MOVE, says("Moved it.")], {
      "PATCH /deals/9": deal({ stage: "negotiation" }),
    });
    await ask("Move it");
    const card = within(await inPanel().findByRole("region", { name: "Move deal" }));
    expect(card.getByText("Website rebuild: Proposal to Negotiation")).toBeInTheDocument();
    expect(writes(calls).filter((c) => c.method === "PATCH")).toEqual([]);

    await user.dblClick(card.getByRole("button", { name: "Confirm" }));

    expect(await card.findByText("Done")).toBeInTheDocument();
    await inPanel().findByText("Moved it.");
    expect(writes(calls).filter((c) => c.method === "PATCH")).toHaveLength(1);
    expect(results(sent)[0]).toContain("Done. The change was saved");
  });

  it("changes nothing on Cancel, and tells the model", async () => {
    const { ask, press, inPanel, calls, sent } = await openPanel([MOVE, says("Left it.")]);
    await ask("Move it");
    await inPanel().findByRole("region", { name: "Move deal" });

    await press("Cancel");

    expect(await inPanel().findByText("Cancelled. Nothing changed.")).toBeInTheDocument();
    await inPanel().findByText("Left it.");
    expect(writes(calls).filter((c) => c.method === "PATCH")).toEqual([]);
    expect(results(sent)).toEqual(["The person cancelled. Nothing changed."]);
  });

  it("says why a save was refused", async () => {
    const { ask, press, inPanel, sent } = await openPanel([MOVE, says("It failed.")], {
      "PATCH /deals/9": Response.json({ detail: "Deal not found." }, { status: 404 }),
    });
    await ask("Move it");
    await inPanel().findByRole("region", { name: "Move deal" });

    await press("Confirm");

    expect(await inPanel().findByText("Deal not found.")).toBeInTheDocument();
    await inPanel().findByText("It failed.");
    expect(results(sent)[0]).toBe("It failed, and nothing changed: Deal not found.");
  });

  it("is still waiting after the panel closes", async () => {
    const { ask, press, user, inPanel } = await openPanel([MOVE]);
    await ask("Move it");
    await inPanel().findByRole("region", { name: "Move deal" });

    await press("Close");
    await user.click(screen.getByRole("button", { name: "Copilot" }));

    expect(inPanel().getByRole("button", { name: "Confirm" })).toBeEnabled();
  });

  it.each([
    ["a new message", "ask"],
    ["Stop", "Stop"],
  ])("is cancelled by %s, and every call still gets a result", async (_what, how) => {
    const two = uses(["edit_deal", { id: 9, stage: "won" }], ["find_deals", {}]);
    const { ask, press, inPanel, sent } = await openPanel([two, says("Right.")]);
    await ask("Move it");
    await inPanel().findByRole("region", { name: "Move deal" });

    if (how === "Stop") await press("Stop");
    await ask("Never mind");

    await inPanel().findByText("Right.");
    expect(inPanel().getByText("Cancelled. Nothing changed.")).toBeInTheDocument();
    expect(results(sent)).toEqual([
      "The person cancelled. Nothing changed.",
      "The person cancelled. Nothing changed.",
    ]);
    expect(sent.at(-1)!.at(-1)).toEqual({ role: "user", content: "Never mind" });
  });

  it("is gone after Clear, which starts a new conversation", async () => {
    const { ask, press, inPanel, sent } = await openPanel([MOVE, says("Hello.")]);
    await ask("Move it");
    await inPanel().findByRole("region", { name: "Move deal" });

    await press("Clear");
    await ask("Hi");

    await inPanel().findByText("Hello.");
    expect(sent.at(-1)).toEqual([{ role: "user", content: "Hi" }]);
  });
});
