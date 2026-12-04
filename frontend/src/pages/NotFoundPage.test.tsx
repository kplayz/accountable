import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { currentLocation, renderApp } from "@/test/render";
import { NotFoundPage } from "./NotFoundPage";

describe("NotFoundPage", () => {
  it("says there's nothing here and links back to the dashboard", async () => {
    const user = userEvent.setup();
    renderApp(<NotFoundPage />, { route: "/reports" });
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByText("There's nothing at this address.")).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Go to the dashboard" }));
    expect(currentLocation()).toBe("/");
  });
});
