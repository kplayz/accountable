import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeToggle } from "./ThemeToggle";

// Spec 2.7: the "Dark mode" switch turns dark mode on and off and remembers the choice.

const darkMode = () => screen.getByRole("switch", { name: "Dark mode" });
const isDark = () => document.documentElement.classList.contains("dark");
const saved = () => localStorage.getItem("accountable-theme");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ThemeToggle", () => {
  it("is off by default, in light mode", () => {
    render(<ThemeToggle />);
    expect(darkMode()).not.toBeChecked();
    expect(isDark()).toBe(false);
  });

  it("turns dark mode on and off with a click, and saves the choice", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);

    await user.click(darkMode());
    expect(darkMode()).toBeChecked();
    expect(isDark()).toBe(true);
    expect(saved()).toBe("dark");

    await user.click(darkMode());
    expect(darkMode()).not.toBeChecked();
    expect(isDark()).toBe(false);
    expect(saved()).toBe("light");
  });

  it("turns dark mode on and off with Space", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    darkMode().focus();

    await user.keyboard(" ");
    expect(darkMode()).toBeChecked();
    expect(isDark()).toBe(true);
    expect(saved()).toBe("dark");

    await user.keyboard(" ");
    expect(darkMode()).not.toBeChecked();
    expect(isDark()).toBe(false);
    expect(saved()).toBe("light");
  });

  it("starts on when the page is already in dark mode", () => {
    document.documentElement.classList.add("dark");
    render(<ThemeToggle />);
    expect(darkMode()).toBeChecked();
  });

  it("still switches, with nothing in the console, when the choice can't be saved", async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });
    const consoleError = vi.spyOn(console, "error");
    render(<ThemeToggle />);

    await user.click(darkMode());
    expect(darkMode()).toBeChecked();
    expect(isDark()).toBe(true);
    expect(consoleError).not.toHaveBeenCalled();
  });
});
