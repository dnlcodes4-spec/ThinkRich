import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { EraseState } from "./actions";

const erase = vi.hoisted(() => vi.fn());
vi.mock("./actions", () => ({ erasePerson: erase }));

import { ErasePersonButton } from "./erase-person-button";

describe("ErasePersonButton", () => {
  beforeEach(() => erase.mockReset());

  it("hides the destructive form behind a collapsed button", () => {
    render(<ErasePersonButton memberId="m1" name="Ada Obi" />);
    expect(screen.getByRole("button", { name: "Erase completely" })).toBeInTheDocument();
    expect(screen.queryByText(/every record of them is removed/i)).not.toBeInTheDocument();
  });

  it("expands to a typed-name confirmation, carrying the member id and expected name", async () => {
    const user = userEvent.setup();
    render(<ErasePersonButton memberId="m1" name="Ada Obi" />);
    await user.click(screen.getByRole("button", { name: "Erase completely" }));

    expect(screen.getByText(/every record of them is removed/i)).toBeInTheDocument();
    // The confirmation carries what the action checks server-side.
    expect(screen.getByDisplayValue("m1")).toBeInTheDocument(); // hidden member_id
    expect(screen.getByDisplayValue("Ada Obi")).toBeInTheDocument(); // hidden expected
    expect(screen.getByRole("button", { name: "Erase permanently" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
  });

  it("shows the success message the action returns and hides the controls", async () => {
    const result: EraseState = { status: "success", message: "Erased Ada Obi. Every record of them was removed." };
    erase.mockImplementation(() => result);
    const user = userEvent.setup();
    render(<ErasePersonButton memberId="m1" name="Ada Obi" />);
    await user.click(screen.getByRole("button", { name: "Erase completely" }));
    await user.type(screen.getByLabelText("Type their full name to confirm"), "Ada Obi");
    await user.click(screen.getByRole("button", { name: "Erase permanently" }));

    expect(await screen.findByText(/Every record of them was removed/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Erase permanently" })).not.toBeInTheDocument();
  });

  it("surfaces an action error (e.g. a mismatched name) without erasing", async () => {
    const result: EraseState = { status: "error", message: "The name you typed does not match. Nothing was erased." };
    erase.mockImplementation(() => result);
    const user = userEvent.setup();
    render(<ErasePersonButton memberId="m1" name="Ada Obi" />);
    await user.click(screen.getByRole("button", { name: "Erase completely" }));
    await user.type(screen.getByLabelText("Type their full name to confirm"), "wrong");
    await user.click(screen.getByRole("button", { name: "Erase permanently" }));

    expect(await screen.findByText(/does not match/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Erase permanently" })).toBeInTheDocument();
  });
});
