import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import indexHtml from "../../index.html?raw";
import { ThemeToggle } from "./ThemeToggle";

// Spec 2.7: index.html sets dark mode from the saved choice before the page draws. These run the
// script from the file itself, as the browser would on a reload.

const script = indexHtml.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? "";
const reload = () => new Function(script)();
const isDark = () => document.documentElement.classList.contains("dark");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the saved mode in index.html", () => {
  it("is a script in index.html", () => {
    expect(script).toContain("localStorage");
  });

  it("starts in dark mode when dark was saved", () => {
    localStorage.setItem("accountable-theme", "dark");
    reload();
    expect(isDark()).toBe(true);
  });

  it.each([
    ["light was saved", "light"],
    ["nothing was saved", null],
    ["an unknown value was saved", "midnight"],
  ])("starts in light mode when %s", (_, value) => {
    if (value !== null) localStorage.setItem("accountable-theme", value);
    reload();
    expect(isDark()).toBe(false);
  });

  it("starts in light mode, with no error, when storage can't be read", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Access is denied.", "SecurityError");
    });
    const consoleError = vi.spyOn(console, "error");
    expect(reload).not.toThrow();
    expect(isDark()).toBe(false);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("reads back the choice the switch saved", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    const darkMode = screen.getByRole("switch", { name: "Dark mode" });

    await user.click(darkMode);
    document.documentElement.classList.remove("dark"); // a new page starts with no class
    reload();
    expect(isDark()).toBe(true);

    await user.click(darkMode);
    reload();
    expect(isDark()).toBe(false);
  });
});
