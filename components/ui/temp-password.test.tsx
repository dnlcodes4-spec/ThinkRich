import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TempPassword } from "./temp-password";

describe("TempPassword", () => {
  it("copies exactly the password and confirms it", async () => {
    const user = userEvent.setup();
    render(<TempPassword value="Abc-123-xyz" />);
    await user.click(screen.getByRole("button", { name: "Copy password" }));
    expect(await navigator.clipboard.readText()).toBe("Abc-123-xyz");
    expect(screen.getByRole("status")).toHaveTextContent("Password copied.");
  });

  it("never claims success when the browser refuses, and selects the password", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
    render(<TempPassword value="Abc-123-xyz" />);
    await user.click(screen.getByRole("button", { name: "Copy password" }));
    expect(screen.getByRole("status")).toHaveTextContent(/copy it by hand/i);
    expect(screen.queryByText("Copied")).not.toBeInTheDocument();
    expect(window.getSelection()?.toString()).toBe("Abc-123-xyz");
  });

  it("renders nothing without a password", () => {
    const { container } = render(<TempPassword />);
    expect(container).toBeEmptyDOMElement();
  });
});
