import { describe, expect, it } from "vitest";
import {
  activityDeleteText,
  contactDeleteText,
  dealDeleteText,
  organizationDeleteText,
} from "./deleteImpact";

describe("organizationDeleteText", () => {
  it("matches the spec's sentence", () => {
    expect(
      organizationDeleteText("Harbor Health", { deals: 4, activities: 23, contacts_kept: 6 }),
    ).toBe(
      "Delete Harbor Health? This also deletes its 4 deals and the 23 activities on them. " +
        "Its 6 contacts are kept, with no organization. This can't be undone.",
    );
  });
  it("handles one of each", () => {
    expect(
      organizationDeleteText("Harbor Health", { deals: 1, activities: 1, contacts_kept: 1 }),
    ).toBe(
      "Delete Harbor Health? This also deletes its 1 deal and the 1 activity on it. " +
        "Its 1 contact is kept, with no organization. This can't be undone.",
    );
  });
  it("handles none", () => {
    expect(
      organizationDeleteText("Harbor Health", { deals: 0, activities: 0, contacts_kept: 0 }),
    ).toBe("Delete Harbor Health? This can't be undone.");
    expect(
      organizationDeleteText("Harbor Health", { deals: 2, activities: 0, contacts_kept: 0 }),
    ).toBe("Delete Harbor Health? This also deletes its 2 deals. This can't be undone.");
  });
});

describe("contactDeleteText", () => {
  it("matches the spec's sentence", () => {
    expect(contactDeleteText("Dana Reyes", { activities: 9, deals_kept: 2 })).toBe(
      "Delete Dana Reyes? The 9 activities logged on this contact are deleted. " +
        "The 2 deals where they're main contact are kept, with no main contact. This can't be undone.",
    );
  });
  it("handles one and none", () => {
    expect(contactDeleteText("Dana Reyes", { activities: 1, deals_kept: 1 })).toBe(
      "Delete Dana Reyes? The 1 activity logged on this contact is deleted. " +
        "The 1 deal where they're main contact is kept, with no main contact. This can't be undone.",
    );
    expect(contactDeleteText("Dana Reyes", { activities: 0, deals_kept: 0 })).toBe(
      "Delete Dana Reyes? This can't be undone.",
    );
  });
});

describe("dealDeleteText", () => {
  it("counts the activities, with one, many and none", () => {
    expect(dealDeleteText("Website rebuild", { activities: 5 })).toBe(
      "Delete Website rebuild? The 5 activities logged on this deal are deleted. This can't be undone.",
    );
    expect(dealDeleteText("Website rebuild", { activities: 1 })).toBe(
      "Delete Website rebuild? The 1 activity logged on this deal is deleted. This can't be undone.",
    );
    expect(dealDeleteText("Website rebuild", { activities: 0 })).toBe(
      "Delete Website rebuild? This can't be undone.",
    );
  });
});

describe("activityDeleteText", () => {
  it("names the kind", () => {
    expect(activityDeleteText("note")).toBe("Delete this note? This can't be undone.");
  });
});
