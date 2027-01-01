import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BulkRow } from "./bulk-roster";

// The row cells and the server action pull server-only code; stub them.
const notify = vi.hoisted(() => vi.fn());
vi.mock("./bulk-actions", () => ({ bulkNotify: notify }));
vi.mock("./member-login-cell", () => ({ MemberLoginCell: () => <span>login</span> }));
vi.mock("./row-actions", () => ({ RowActions: () => <span>actions</span> }));

import { BulkRoster } from "./bulk-roster";

const ROWS: BulkRow[] = [
  { id: "a", membership_number: "TWM-1", full_name: "Ada Obi", status: "active", created_at: "2026-12-01T00:00:00Z", email: "a@x.com", user_id: "u1" },
  { id: "b", membership_number: "TWM-2", full_name: "Ngozi Eze", status: "active", created_at: "2026-12-02T00:00:00Z", email: null, user_id: null },
];

describe("BulkRoster", () => {
  beforeEach(() => notify.mockReset());

  it("shows no bulk bar until something is selected", () => {
    render(<BulkRoster rows={ROWS} />);
    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();
  });

  it("reveals the bulk bar with the count when a row is selected", async () => {
    const user = userEvent.setup();
    render(<BulkRoster rows={ROWS} />);
    // The desktop + mobile layouts both render a checkbox per row; pick the first for Ada.
    await user.click(screen.getAllByLabelText("Select Ada Obi")[0]);
    expect(screen.getByText("1 voter selected")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Message them" })).toBeInTheDocument();
  });

  it("select-all selects every shown row", async () => {
    const user = userEvent.setup();
    render(<BulkRoster rows={ROWS} />);
    await user.click(screen.getByLabelText("Select everyone shown"));
    expect(screen.getByText("2 voters selected")).toBeInTheDocument();
  });

  it("says who the message cannot reach, and counts only those it can", async () => {
    const user = userEvent.setup();
    render(<BulkRoster rows={ROWS} />);
    await user.click(screen.getByLabelText("Select everyone shown"));
    await user.click(screen.getByRole("button", { name: "Message them" }));
    expect(screen.getByRole("dialog", { name: "Message 2 voters" })).toBeInTheDocument();
    expect(screen.getByText(/1 of 2 voters has no app login/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send to 1 voter" })).toBeEnabled();
  });

  it("cannot be sent when nobody selected has a login", async () => {
    const user = userEvent.setup();
    render(<BulkRoster rows={ROWS} />);
    await user.click(screen.getAllByLabelText("Select Ngozi Eze")[0]);
    await user.click(screen.getByRole("button", { name: "Message them" }));
    expect(screen.getByRole("button", { name: "No one to send to" })).toBeDisabled();
  });

  it("closes and clears after sending, and a second message can still be written", async () => {
    notify.mockResolvedValue({ status: "success", message: "Message sent to 1 voter." });
    const user = userEvent.setup();
    render(<BulkRoster rows={ROWS} />);
    await user.click(screen.getAllByLabelText("Select Ada Obi")[0]);
    await user.click(screen.getByRole("button", { name: "Message them" }));
    await user.type(screen.getByLabelText("Message"), "Meeting on Saturday");
    await user.click(screen.getByRole("button", { name: "Send to 1 voter" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const sent = notify.mock.calls[0][1] as FormData;
    expect(sent.get("ids")).toBe("a");
    expect(sent.get("message")).toBe("Meeting on Saturday");
    expect(screen.queryByText("1 voter selected")).not.toBeInTheDocument();
    await user.click(screen.getAllByLabelText("Select Ada Obi")[0]);
    expect(screen.getByText("1 voter selected")).toBeInTheDocument();
  });

  it("keeps what was typed when sending fails", async () => {
    notify.mockResolvedValue({ status: "error", message: "Could not send the message. Please try again." });
    const user = userEvent.setup();
    render(<BulkRoster rows={ROWS} />);
    await user.click(screen.getAllByLabelText("Select Ada Obi")[0]);
    await user.click(screen.getByRole("button", { name: "Message them" }));
    await user.type(screen.getByLabelText("Message"), "Meeting on Saturday");
    await user.click(screen.getByRole("button", { name: "Send to 1 voter" }));
    expect(await screen.findByText(/Could not send/)).toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toHaveValue("Meeting on Saturday");
  });

  it("does not count a removed voter as someone a message can reach", async () => {
    const user = userEvent.setup();
    render(<BulkRoster rows={[ROWS[0], { ...ROWS[1], user_id: "u2", status: "deleted" }]} />);
    await user.click(screen.getByLabelText("Select everyone shown"));
    await user.click(screen.getByRole("button", { name: "Message them" }));
    expect(screen.getByRole("button", { name: "Send to 1 voter" })).toBeEnabled();
  });

  it("forgets anyone who is no longer on screen", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<BulkRoster rows={ROWS} />);
    await user.click(screen.getByLabelText("Select everyone shown"));
    rerender(<BulkRoster rows={[ROWS[0]]} />);
    expect(screen.getByText("1 voter selected")).toBeInTheDocument();
  });

  it("opens the list for ticking on a phone, and clears it again on Done", async () => {
    const user = userEvent.setup();
    render(<BulkRoster rows={ROWS} />);
    expect(screen.getAllByLabelText("Select Ada Obi")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Select" }));
    await user.click(screen.getAllByLabelText(/^Select Ada Obi/)[1]);
    expect(screen.getByText("1 voter selected")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByText(/selected/)).not.toBeInTheDocument();
  });
});
