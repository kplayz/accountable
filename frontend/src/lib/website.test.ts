import { describe, expect, it } from "vitest";
import { displayWebsite, withScheme } from "./website";

describe("website", () => {
  it("adds https:// when there's no scheme", () => {
    expect(withScheme("harborhealth.example")).toBe("https://harborhealth.example");
  });

  it("keeps an existing scheme", () => {
    expect(withScheme("http://old.example")).toBe("http://old.example");
    expect(withScheme("https://harborhealth.example")).toBe("https://harborhealth.example");
  });

  it("shows the address without its scheme", () => {
    expect(displayWebsite("https://harborhealth.example/")).toBe("harborhealth.example");
    expect(displayWebsite("http://old.example/about")).toBe("old.example/about");
  });
});
