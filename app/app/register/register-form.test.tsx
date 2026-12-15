import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RegisterState } from "./actions";

// Stand in for the server action. It mirrors the real one's contract for this
// test: a failed submit returns status "error" AND echoes the submitted field
// values back, which is exactly what lets the form repaint after React 19
// auto-resets an uncontrolled `<form action>`.
const register = vi.hoisted(() => vi.fn());
vi.mock("./actions", () => ({ registerMember: register }));

import { RegisterMemberForm } from "./register-form";

describe("RegisterMemberForm", () => {
  beforeEach(() => register.mockReset());

  it("keeps the fields the registrar typed after a validation error", async () => {
    // Regression (CR/UX): React 19 resets an uncontrolled `<form action>` once the
    // action settles, including on error, which used to blank every field except
    // the VIN. The action now echoes the values (text inputs repaint from them)
    // and the selects are controlled (their state rides through the reset).
    const echoed: RegisterState = {
      status: "error",
      message: "Enter the voter's phone number.",
      fieldErrors: { phone: "Enter the voter's phone number." },
      values: {
        full_name: "Ada Obi",
        date_of_birth: "",
        nin: "12345678901",
        vin: "",
        phone: "",
        gender: "male",
        email: "ada@example.com",
        account_number: "",
        account_name: "",
        bank_name: "",
        registered_by: "",
      },
    };
    register.mockImplementation(() => echoed);

    const user = userEvent.setup();
    render(<RegisterMemberForm pollingUnitId={null} leaders={[]} />);

    await user.type(screen.getByLabelText("Full name"), "Ada Obi");
    await user.type(screen.getByLabelText("NIN"), "12345678901");
    await user.selectOptions(screen.getByLabelText("Gender"), "male");
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    // Phone left blank on purpose, to trigger the error path.

    await user.click(screen.getByRole("button", { name: "Register member" }));

    // The action ran, and the form did not unmount to the success receipt.
    expect(register).toHaveBeenCalledTimes(1);

    // The values the registrar typed are still there, not wiped by the reset.
    expect(await screen.findByLabelText("Full name")).toHaveValue("Ada Obi");
    expect(screen.getByLabelText("NIN")).toHaveValue("12345678901");
    expect(screen.getByLabelText("Gender")).toHaveValue("male");
    expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
    // And the error is surfaced (shown both inline under the field and in the
    // form-level summary).
    expect(screen.getAllByText("Enter the voter's phone number.").length).toBeGreaterThan(0);
  });

  it("shows the success receipt with the membership number on success", async () => {
    const success: RegisterState = {
      status: "success",
      membershipNumber: "TWM-OY-10-000123",
      message: "Voter registered.",
    };
    register.mockImplementation(() => success);

    const user = userEvent.setup();
    render(<RegisterMemberForm pollingUnitId={null} leaders={[]} />);
    await user.type(screen.getByLabelText("Full name"), "Ada Obi");
    await user.click(screen.getByRole("button", { name: "Register member" }));

    expect(await screen.findByText("TWM-OY-10-000123")).toBeInTheDocument();
  });
});
