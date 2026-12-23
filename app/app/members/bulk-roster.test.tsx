import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BulkRow } from "./bulk-roster";

// The row cells and the server action pull server-only code; stub them.
vi.mock("./bulk-actions", () => ({ bulkNotify: vi.fn(() => ({ status: "idle" })) }));
vi.mock("./member-login-cell", () => ({ MemberLoginCell: () => <span>login</span> }));
vi.mock("./member-lifecycle-cell", () => ({ MemberLifecycleCell: () => <span>lifecycle</span> }));

import { BulkRoster } from "./bulk-roster";

const ROWS: BulkRow[] = [
  { id: "a", membership_number: "TWM-1", full_name: "Ada Obi", status: "active", created_at: "2026-12-01T00:00:00Z", email: "a@x.com", user_id: "u1" },
  { id: "b", membership_number: "TWM-2", full_name: "Ngozi Eze", status: "active", created_at: "2026-12-02T00:00:00Z", email: null, user_id: null },
];

describe("BulkRoster", () => {
  it("shows no bulk bar until something is selected", () => {
    render(<BulkRoster rows={ROWS} retention={{}} />);
    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();
  });

  it("reveals the bulk bar with the count and send button when a row is selected", async () => {
    const user = userEvent.setup();
    render(<BulkRoster rows={ROWS} retention={{}} />);
    // The desktop + mobile layouts both render a checkbox per row; pick the first for Ada.
    await user.click(screen.getAllByLabelText("Select Ada Obi")[0]);
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send to 1" })).toBeInTheDocument();
  });

  it("select-all selects every shown row", async () => {
    const user = userEvent.setup();
    render(<BulkRoster rows={ROWS} retention={{}} />);
    await user.click(screen.getByLabelText("Select all on this page"));
    expect(screen.getByText("2 selected")).toBeInTheDocument();
  });
});
