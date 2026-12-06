import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Stamps } from "@/api/types";
import { PRIYA, SAM } from "@/test/records";
import { AddedBy } from "./AddedBy";

// Times are UTC; the tests run in Los Angeles, 8 hours behind in December.
const added = "2026-12-03T17:00:00Z";
const changed = "2026-12-04T18:30:00Z";

function renderAddedBy(record: Stamps) {
  const { container } = render(<AddedBy record={record} />);
  return Array.from(container.querySelectorAll("p"), (line) => line.textContent);
}

describe("AddedBy (R25)", () => {
  it("says who added the record and who last changed it, and when", () => {
    const lines = renderAddedBy({
      created_at: added,
      created_by: PRIYA,
      updated_at: changed,
      updated_by: SAM,
    });
    expect(lines).toEqual([
      "Added by Priya Shah on Dec 3, 2026",
      "Last changed by Sam Okafor on Dec 4, 2026",
    ]);
  });

  it("says only who added it while it hasn't changed since", () => {
    const lines = renderAddedBy({
      created_at: added,
      created_by: PRIYA,
      updated_at: added,
      updated_by: PRIYA,
    });
    expect(lines).toEqual(["Added by Priya Shah on Dec 3, 2026"]);
  });

  it("shows the name it's given, which is the email for a person with no name (R26)", () => {
    renderAddedBy({
      created_at: added,
      created_by: {
        id: "00000000-0000-4000-8000-000000000004",
        name: "jordan@accountable.example",
      },
      updated_at: added,
      updated_by: null,
    });
    expect(screen.getByText("Added by jordan@accountable.example on Dec 3, 2026")).toBeVisible();
  });

  it("says only when it was added for a record from before sign-in", () => {
    const lines = renderAddedBy({
      created_at: added,
      created_by: null,
      updated_at: changed,
      updated_by: null,
    });
    expect(lines).toEqual(["Added on Dec 3, 2026"]);
  });

  it("says who changed a record from before sign-in once someone has", () => {
    const lines = renderAddedBy({
      created_at: added,
      created_by: null,
      updated_at: changed,
      updated_by: SAM,
    });
    expect(lines).toEqual(["Added on Dec 3, 2026", "Last changed by Sam Okafor on Dec 4, 2026"]);
  });
});
