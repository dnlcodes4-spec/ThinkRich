import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemberLoginCell } from "./member-login-cell";

const actions = vi.hoisted(() => ({
  addMemberEmailAction: vi.fn(),
  provisionMemberLoginAction: vi.fn(),
  resetMemberLoginPasswordAction: vi.fn(),
}));
const refresh = vi.hoisted(() => vi.fn());
vi.mock("./provision-login", () => actions);
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

const cell = (props: Partial<Parameters<typeof MemberLoginCell>[0]> = {}) =>
  render(<MemberLoginCell id="m1" name="Ada Obi" hasLogin={false} hasEmail {...props} />);

beforeEach(() => vi.clearAllMocks());

describe("MemberLoginCell", () => {
  it("says they have a login once the password has been handed over", async () => {
    actions.provisionMemberLoginAction.mockResolvedValue({ status: "success", tempPassword: "sample-only" });
    cell();
    fireEvent.click(screen.getByRole("button", { name: /Create login/ }));
    expect(await screen.findByText("sample-only")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByText("Has login")).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("does not claim a login when only the email could be saved", async () => {
    actions.addMemberEmailAction.mockResolvedValue({ status: "success", message: "The login could not be created." });
    cell({ hasEmail: false });
    fireEvent.click(screen.getByRole("button", { name: /Add email/ }));
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: "ada@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Save and create login" }));
    expect(await screen.findByText("The login could not be created.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByText("Has login")).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("offers nothing for someone removed from the movement", () => {
    cell({ removed: true });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
