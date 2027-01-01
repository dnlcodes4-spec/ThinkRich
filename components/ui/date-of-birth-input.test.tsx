import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DateOfBirthInput, toIsoDate } from "./date-of-birth-input";

const sent = (c: HTMLElement) => c.querySelector<HTMLInputElement>("input[name=date_of_birth]")?.value;

describe("toIsoDate", () => {
  it("pads the day and month", () => expect(toIsoDate("4", "5", "1992")).toBe("1992-05-04"));
  it("is empty only when nothing was typed", () => {
    expect(toIsoDate("", "", "")).toBe("");
    expect(toIsoDate("4", "", "1992")).toBe("invalid");
  });
  it("refuses a day that does not exist", () => {
    expect(toIsoDate("31", "2", "1992")).toBe("invalid");
    expect(toIsoDate("29", "2", "1992")).toBe("1992-02-29");
    expect(toIsoDate("29", "2", "1993")).toBe("invalid");
  });
  it("refuses a two-digit year", () => expect(toIsoDate("4", "5", "92")).toBe("invalid"));
});

describe("DateOfBirthInput", () => {
  it("submits what was typed as one date, ignoring anything that is not a digit", async () => {
    const user = userEvent.setup();
    const { container } = render(<DateOfBirthInput />);
    await user.type(screen.getByLabelText("Day"), "1a4");
    await user.type(screen.getByLabelText("Month"), "5");
    await user.type(screen.getByLabelText("Year"), "1992");
    expect(sent(container)).toBe("1992-05-14");
  });

  it("starts from a saved date", () => {
    const { container } = render(<DateOfBirthInput defaultValue="1992-05-04" />);
    expect(screen.getByLabelText("Day")).toHaveValue("4");
    expect(sent(container)).toBe("1992-05-04");
  });

  it("ties the error to the group", () => {
    render(<DateOfBirthInput error="Must be 18 or older." />);
    expect(screen.getByRole("group", { name: "Date of birth" })).toHaveAccessibleDescription("Must be 18 or older.");
    expect(screen.getByLabelText("Year")).toHaveAttribute("aria-invalid", "true");
  });
});
