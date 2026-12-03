import { describe, expect, it } from "vitest";
import { mainContactWarning } from "./mainContact";

const harbor = { id: 1, name: "Harbor Health" };
const deal = (id: number) => ({ id, organization: harbor });

describe("mainContactWarning (R12)", () => {
  it("warns for several deals", () => {
    expect(mainContactWarning("Dana Reyes", harbor, 2, [deal(1), deal(2)])).toBe(
      "Dana Reyes will be removed as main contact from 2 deals at Harbor Health.",
    );
  });

  it("warns for one deal, and when leaving for no organization", () => {
    expect(mainContactWarning("Dana Reyes", harbor, null, [deal(1)])).toBe(
      "Dana Reyes will be removed as main contact from 1 deal at Harbor Health.",
    );
  });

  it("says nothing when they aren't main contact on any deal there, or don't move", () => {
    expect(mainContactWarning("Dana Reyes", harbor, 2, [])).toBeNull();
    expect(mainContactWarning("Dana Reyes", harbor, 1, [deal(1)])).toBeNull();
    expect(mainContactWarning("Jordan Avery", null, 2, [])).toBeNull();
  });
});
