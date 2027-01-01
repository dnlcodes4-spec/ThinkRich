import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DateOfBirthInput } from "./date-of-birth-input";
import { Input } from "./input";
import { FormError } from "./form-error";

describe("FormError", () => {
  it("renders nothing when there is no message", () => {
    const { container } = render(<FormError />);
    expect(container).toBeEmptyDOMElement();
  });
  it("announces the error via role=alert", () => {
    render(<FormError message="Could not save." />);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save.");
  });

  it("counts several mistakes and jumps to each box, including the date", async () => {
    const user = userEvent.setup();
    render(
      <form>
        <Input label="Phone number" name="phone" />
        <DateOfBirthInput />
        <FormError
          message={"Enter a phone number.\nEnter the date of birth.\nPick a polling unit."}
          errors={{
            phone: "Enter a phone number.",
            date_of_birth: "Enter the date of birth.",
            polling_unit_id: "Pick a polling unit.",
          }}
          labels={{ phone: "Phone number", date_of_birth: "Date of birth" }}
        />
      </form>,
    );
    expect(screen.getByText("3 things to fix")).toBeInTheDocument();
    // No box for this one, so it is said in words.
    expect(screen.getByRole("listitem")).toHaveTextContent("Pick a polling unit.");
    await user.click(screen.getByRole("button", { name: "Phone number" }));
    expect(screen.getByLabelText("Phone number")).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Date of birth" }));
    expect(screen.getByLabelText("Day")).toHaveFocus();
  });
});
