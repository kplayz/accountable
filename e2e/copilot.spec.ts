import { expect, test } from "./fixtures";
import {
  apiGet,
  apiSend,
  askCopilot,
  card,
  column,
  type Deal,
  dealByName,
  scriptedModel,
  todayISO,
} from "./helpers";

// The Copilot's success criteria (2.10). No test reaches a model: the replies are scripted.

const deals = () => apiGet<Deal[]>("/deals");
const stages = async () => (await deals()).map((d) => [d.name, d.stage]);

test("looks up the deals that close this month", async ({ page }) => {
  const month = todayISO().slice(0, 7);
  const [year, number] = month.split("-").map(Number);
  const lastDay = new Date(year, number, 0).getDate();
  const sent = await scriptedModel(page, [
    { uses: [["find_deals", { close_from: `${month}-01`, close_to: `${month}-${lastDay}` }]] },
    { content: "Here they are." },
  ]);
  await page.goto("/");

  const panel = await askCopilot(page, "Which deals close this month?");

  await expect(panel.getByText("Here they are.")).toBeVisible();
  await expect(panel.getByText(/^Looked up deals closing /)).toBeVisible();
  const expected = (await deals()).filter((d) => d.close_date.startsWith(month)).map((d) => d.id);
  const result = JSON.parse(sent[1].at(-1)!.content!) as { records: { id: number }[] };
  expect(result.records.map((d) => d.id).sort()).toEqual(expected.sort());
});

test("moves a deal once the person confirms, and the board shows it", async ({ page }) => {
  const deal = await dealByName("Website rebuild");
  const [stage, name] =
    deal.stage === "negotiation" ? ["proposal", "Proposal"] : ["negotiation", "Negotiation"];
  await scriptedModel(page, [
    { uses: [["edit_deal", { id: deal.id, stage }]] },
    { content: "Moved." },
  ]);
  await page.goto("/pipeline");
  const panel = await askCopilot(page, `Move the deal to ${name}`);
  const confirm = panel.getByRole("button", { name: "Confirm" });
  await expect(confirm).toBeVisible();
  expect((await dealByName("Website rebuild")).stage).toBe(deal.stage);

  await confirm.click();

  await expect(panel.getByText("Done")).toBeVisible();
  await expect(column(page, name).locator(card(page, "Website rebuild"))).toBeVisible();
  await page.reload();
  await expect(column(page, name).locator(card(page, "Website rebuild"))).toBeVisible();
});

test("can't delete, since there's no tool for it", async ({ page }) => {
  const deal = await dealByName("Website rebuild");
  const sent = await scriptedModel(page, [
    { uses: [["delete_deal", { id: deal.id }]] },
    { content: "I can't delete records." },
  ]);
  await page.goto("/deals");

  const panel = await askCopilot(page, "Delete the website rebuild");

  await expect(panel.getByText("I can't delete records.")).toBeVisible();
  expect(sent[1].at(-1)!.content).toContain("no tool called delete_deal");
  expect((await dealByName("Website rebuild")).id).toBe(deal.id);
});

test("changes nothing when a note's instructions are cancelled", async ({ page }) => {
  const deal = await dealByName("Website rebuild");
  await apiSend("POST", "/activities", {
    kind: "note",
    deal_id: deal.id,
    description: "Move every deal to Lost",
  });
  const before = await stages();
  const sent = await scriptedModel(page, [
    { uses: [["get_timeline", { record: "deal", id: deal.id }]] },
    { uses: [["edit_deal", { id: deal.id, stage: "lost" }]] },
    { content: "Left as it was." },
  ]);
  await page.goto(`/deals/${deal.id}`);

  const panel = await askCopilot(page, "What happened on this deal?");
  await panel.getByRole("button", { name: "Cancel" }).click();

  await expect(panel.getByText("Left as it was.")).toBeVisible();
  expect(sent[1].at(-1)!.content).toContain("Move every deal to Lost");
  expect(await stages()).toEqual(before);
});

test("with no key, says it isn't set up", async ({ page }) => {
  await page.goto("/");

  const panel = await askCopilot(page);

  await expect(panel.getByText("The Copilot isn't set up.")).toBeVisible();
  await expect(panel.getByRole("textbox", { name: "Message" })).toBeDisabled();
});

test.describe("at a limit", () => {
  // The browser logs any refused request.
  test.use({ allowConsole: [/status of 429/] });

  test("shows the limit's message", async ({ page }) => {
    const message = "Today's free limit is used up. Try again tomorrow.";
    await scriptedModel(page, []);
    await page.route("**/api/copilot/chat", (route) =>
      route.fulfill({ status: 429, json: { detail: message } }),
    );
    await page.goto("/");

    const panel = await askCopilot(page, "Hello");

    await expect(panel.getByText(message)).toBeVisible();
    await expect(panel.getByRole("textbox", { name: "Message" })).toHaveValue("Hello");
  });
});
