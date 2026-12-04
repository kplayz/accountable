import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("keeps the theme's text sizes when a text color follows", () => {
    expect(cn("text-small", "text-ink-muted")).toBe("text-small text-ink-muted");
    expect(cn("text-section font-semibold", "text-rasp-ink")).toBe(
      "text-section font-semibold text-rasp-ink",
    );
  });

  it("lets a later size, corner or shadow win", () => {
    expect(cn("text-small", "text-[11px]")).toBe("text-[11px]");
    expect(cn("rounded-control", "rounded-full")).toBe("rounded-full");
    expect(cn("shadow-card", "shadow-none")).toBe("shadow-none");
  });
});
