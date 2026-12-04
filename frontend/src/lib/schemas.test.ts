import { describe, expect, it } from "vitest";
import {
  activitySchema,
  contactSchema,
  dealSchema,
  organizationSchema,
  parseDollars,
} from "./schemas";

const deal = {
  name: "Website rebuild",
  organization_id: 1,
  main_contact_id: null,
  stage: "proposal" as const,
  value: "92,000",
  probability: "50",
  close_date: "2027-01-29",
};

function errorFor(
  result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } },
  field: string,
) {
  return result.error?.issues.find((i) => i.path[0] === field)?.message;
}

describe("dealSchema", () => {
  it("accepts a complete deal", () => {
    expect(dealSchema.safeParse(deal).success).toBe(true);
  });

  it("needs an organization", () => {
    expect(
      errorFor(dealSchema.safeParse({ ...deal, organization_id: null }), "organization_id"),
    ).toBe("Choose an organization.");
  });

  it("checks the value and probability ranges", () => {
    expect(dealSchema.safeParse({ ...deal, value: "$100,000,000" }).success).toBe(true);
    expect(dealSchema.safeParse({ ...deal, value: "0" }).success).toBe(true);
    expect(errorFor(dealSchema.safeParse({ ...deal, value: "100000001" }), "value")).toMatch(
      /whole dollar/,
    );
    expect(dealSchema.safeParse({ ...deal, value: "-5" }).success).toBe(false);
    expect(dealSchema.safeParse({ ...deal, value: "10.50" }).success).toBe(false);
    expect(dealSchema.safeParse({ ...deal, probability: "100" }).success).toBe(true);
    expect(errorFor(dealSchema.safeParse({ ...deal, probability: "101" }), "probability")).toMatch(
      /0 to 100/,
    );
  });

  it("needs a close date", () => {
    expect(errorFor(dealSchema.safeParse({ ...deal, close_date: "" }), "close_date")).toBe(
      "Enter a close date.",
    );
  });
});

describe("names", () => {
  it("are required and up to 200 characters", () => {
    expect(
      organizationSchema.safeParse({ name: "x".repeat(200), website: "", industry: "", notes: "" })
        .success,
    ).toBe(true);
    const long = organizationSchema.safeParse({
      name: "x".repeat(201),
      website: "",
      industry: "",
      notes: "",
    });
    expect(errorFor(long, "name")).toBe("Use 200 characters or fewer.");
    const blank = organizationSchema.safeParse({
      name: "   ",
      website: "",
      industry: "",
      notes: "",
    });
    expect(errorFor(blank, "name")).toBe("Enter a name.");
  });
});

describe("contactSchema", () => {
  const contact = {
    name: "Dana Reyes",
    email: "",
    phone: "",
    job_title: "",
    organization_id: null,
    status: "lead" as const,
  };
  it("checks the email's shape, and allows none", () => {
    expect(contactSchema.safeParse(contact).success).toBe(true);
    expect(contactSchema.safeParse({ ...contact, email: "dana@harbor.example" }).success).toBe(
      true,
    );
    expect(errorFor(contactSchema.safeParse({ ...contact, email: "dana@harbor" }), "email")).toBe(
      "Enter an email address like dana@example.com.",
    );
  });
});

describe("activitySchema", () => {
  it("needs a type and a description", () => {
    const ok = {
      kind: "call",
      description: "Called",
      occurred_at: "2026-12-03T10:00",
      follow_up_date: "",
    };
    expect(activitySchema.safeParse(ok).success).toBe(true);
    expect(errorFor(activitySchema.safeParse({ ...ok, description: " " }), "description")).toBe(
      "Enter a description.",
    );
    expect(activitySchema.safeParse({ ...ok, kind: "" }).success).toBe(false);
  });
});

describe("parseDollars", () => {
  it("reads dollars with or without the sign and commas", () => {
    expect(parseDollars("$92,000")).toBe(92000);
    expect(parseDollars("92000")).toBe(92000);
    expect(parseDollars("ninety")).toBeNull();
  });
});
