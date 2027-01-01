import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmSubmit } from "./confirm-submit";

function setup() {
  const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
  render(
    <form onSubmit={onSubmit}>
      <ConfirmSubmit label="Remove" question="Remove this candidate?" confirmLabel="Yes, remove" destructive />
    </form>,
  );
  return onSubmit;
}

describe("ConfirmSubmit", () => {
  it("does not submit on the first tap, only on the confirmation", async () => {
    const onSubmit = setup();
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Yes, remove" }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("goes back without submitting on Cancel", async () => {
    const onSubmit = setup();
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
  });

  it("asks in a pop-up that says what will happen", async () => {
    render(
      <ConfirmSubmit label="Reset" question="Reset Ada's password?" detail="Their current one stops working." confirmLabel="Reset password" />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    const dialog = screen.getByRole("dialog", { name: "Reset Ada's password?" });
    expect(dialog).toHaveAccessibleDescription("Their current one stops working.");
  });

  it("closes once the action finishes, so it cannot be run twice by accident", async () => {
    const props = { label: "Reset", question: "Reset?", confirmLabel: "Yes, reset" };
    const { rerender } = render(<ConfirmSubmit {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    rerender(<ConfirmSubmit {...props} loading />);
    expect(screen.getByRole("button", { name: "Yes, reset" })).toBeDisabled();
    rerender(<ConfirmSubmit {...props} />);
    expect(screen.queryByRole("button", { name: "Yes, reset" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset" })).toBeInTheDocument();
  });
});
