import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { RoleModal } from "./role-modal";

const changeRole = vi.hoisted(() => vi.fn());
const placesIn = vi.hoisted(() => vi.fn());
vi.mock("./role-actions", () => ({ changeRole }));
vi.mock("./places", () => ({ placesIn }));

const onClose = vi.fn();
const show = () =>
  render(
    <ToastProvider>
      <RoleModal
        profileId="p1"
        name="Sade Williams"
        scope={{ state_id: "lagos", lga_id: "ikeja", ward_id: null, polling_unit_id: null }}
        options={["ward_admin", "leader", "member"]}
        description="They are an LGA Coordinator for Ikeja."
        onClose={onClose}
      />
    </ToastProvider>,
  );
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  placesIn.mockImplementation(async (level: string, inside: string) =>
    level === "ward" ? [{ id: "w1", name: "Alausa" }, { id: "w2", name: "Oregun" }] : [{ id: `u-${inside}`, name: `Unit in ${inside}` }],
  );
});

describe("RoleModal", () => {
  it("asks only for the places the new role needs", async () => {
    show();
    expect(screen.queryByLabelText("Ward")).toBeNull();
    pick("New role", "ward_admin");
    await screen.findByRole("option", { name: "Alausa" });
    expect(placesIn).toHaveBeenCalledWith("ward", "ikeja");
    expect(screen.queryByLabelText("Polling unit")).toBeNull();
    pick("New role", "member");
    expect(screen.queryByLabelText("Ward")).toBeNull();
    expect(screen.getByText(/keep their own membership/)).toBeInTheDocument();
  });

  it("forgets the polling unit when the ward changes", async () => {
    show();
    pick("New role", "leader");
    await screen.findByRole("option", { name: "Alausa" });
    expect(screen.getByLabelText("Polling unit")).toBeDisabled();
    pick("Ward", "w1");
    await screen.findByRole("option", { name: "Unit in w1" });
    pick("Polling unit", "u-w1");
    pick("Ward", "w2");
    await screen.findByRole("option", { name: "Unit in w2" });
    expect(screen.getByLabelText("Polling unit")).toHaveValue("");
  });

  it("does not show a slow answer under another ward", async () => {
    const answers: Record<string, (v: unknown) => void> = {};
    placesIn.mockImplementation((level: string, inside: string) =>
      level === "ward"
        ? Promise.resolve([{ id: "w1", name: "Alausa" }, { id: "w2", name: "Oregun" }])
        : new Promise((r) => (answers[inside] = r)),
    );
    show();
    pick("New role", "leader");
    await screen.findByRole("option", { name: "Alausa" });
    pick("Ward", "w1");
    pick("Ward", "w2");
    await act(async () => answers.w2([{ id: "b", name: "Second" }]));
    await act(async () => answers.w1([{ id: "a", name: "First" }]));
    expect(screen.getByRole("option", { name: "Second" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "First" })).toBeNull();
  });

  it("offers to try again when a list did not load", async () => {
    placesIn.mockResolvedValueOnce(null);
    show();
    pick("New role", "ward_admin");
    await screen.findByText("This list could not be loaded.");
    press("Try again");
    await screen.findByRole("option", { name: "Alausa" });
  });

  it("keeps the choices when refused, and closes once done", async () => {
    show();
    pick("New role", "ward_admin");
    await screen.findByRole("option", { name: "Alausa" });
    changeRole.mockResolvedValueOnce({ status: "error", message: "Choose a ward.", fieldErrors: { ward_id: "Choose a ward." } });
    press("Change role");
    await screen.findByText("Choose a ward.");
    expect(screen.getByLabelText("New role")).toHaveValue("ward_admin");
    pick("Ward", "w1");
    expect(screen.queryByText("Choose a ward.")).toBeNull();
    changeRole.mockResolvedValueOnce({ status: "success", message: "Sade Williams is now a Ward Coordinator." });
    press("Change role");
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(Object.fromEntries(changeRole.mock.calls[1][1])).toEqual({ profile_id: "p1", new_role: "ward_admin", ward_id: "w1" });
    expect(screen.getByText("Sade Williams is now a Ward Coordinator.")).toBeInTheDocument();
  });

  it("still says what is wrong when the box it is about is not shown", async () => {
    show();
    pick("New role", "member");
    changeRole.mockResolvedValueOnce({ status: "error", message: "Choose a ward.", fieldErrors: { ward_id: "Choose a ward." } });
    press("Change role");
    await screen.findByText("Choose a ward.");
  });
});
