import { describe, expect, it } from "vitest";
import { closeDateQuestion } from "./closeDate";

const TODAY = "2026-12-03";

describe("closeDateQuestion", () => {
  it("asks after a drop from Proposal into Won or Lost when the close date isn't today", () => {
    const won = closeDateQuestion("proposal", "won", "2026-12-18", TODAY);
    expect(won?.title).toBe("Set the close date to today?");
    expect(won?.setLabel).toBe("Set to Dec 3, 2026");
    expect(won?.keepLabel).toBe("Keep Dec 18, 2026");
    expect(closeDateQuestion("proposal", "lost", "2026-11-20", TODAY)).not.toBeNull();
  });

  it("doesn't ask when the date is already today or the card moves within Won", () => {
    expect(closeDateQuestion("proposal", "won", TODAY, TODAY)).toBeNull();
    expect(closeDateQuestion("won", "won", "2026-11-20", TODAY)).toBeNull();
    expect(closeDateQuestion("proposal", "negotiation", "2026-11-20", TODAY)).toBeNull();
  });

  it("words the buttons with both dates", () => {
    const question = closeDateQuestion("negotiation", "won", "2026-10-02", TODAY)!;
    expect(question.setLabel).toBe("Set to Dec 3, 2026");
    expect(question.keepLabel).toBe("Keep Oct 2, 2026");
    expect(question.text).toBe("This deal is now Won. Its close date is Oct 2, 2026.");
  });

  it("says keeping it takes the deal off the board only when it's more than 30 days ago", () => {
    expect(closeDateQuestion("negotiation", "won", "2026-10-02", TODAY)!.note).toBe(
      "Keeping Oct 2, 2026 takes the deal off the board, because Won shows the last 30 days.",
    );
    expect(closeDateQuestion("negotiation", "won", "2026-11-03", TODAY)!.note).toBeNull();
    expect(closeDateQuestion("negotiation", "lost", "2027-01-20", TODAY)!.note).toBeNull();
  });
});
