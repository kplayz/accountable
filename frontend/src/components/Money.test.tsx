import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DateText, Money, ShortMoney } from "./Money";

describe("Money", () => {
  it("shows whole dollars with the currency", () => {
    render(<Money value={125_000} />);
    expect(screen.getByText("$125,000")).toBeInTheDocument();
  });
});

describe("ShortMoney", () => {
  it("shows the short amount, with the full one on hover and for screen readers", () => {
    const { container } = render(<ShortMoney value={1_234_000} />);
    const figure = container.firstElementChild as HTMLElement;
    expect(figure).toHaveTextContent("$1.23M");
    expect(figure).toHaveAttribute("title", "$1,234,000");
    expect(screen.getByText("$1.23M")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("$1,234,000")).toBeInTheDocument();
  });
});

describe("DateText", () => {
  it("shows the day as Dec 3, 2026 and keeps the date machine-readable", () => {
    render(<DateText value="2026-12-03" />);
    expect(screen.getByText("Dec 3, 2026")).toHaveAttribute("datetime", "2026-12-03");
  });
});
