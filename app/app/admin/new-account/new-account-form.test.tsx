import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/toast";
import { NewAccountForm } from "./new-account-form";
import type { Role, Scope } from "./tiers";

const createAccount = vi.hoisted(() => vi.fn());
const placesIn = vi.hoisted(() => vi.fn());
const addWard = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());
vi.mock("./actions", () => ({ createAccount }));
vi.mock("@/app/app/members/places", () => ({ placesIn }));
vi.mock("@/app/app/geography/add-ward/actions", () => ({ addWard }));
vi.mock("@/app/app/geography/add-unit/actions", () => ({ addPollingUnit: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const lagos: Scope = { state_id: "lagos", lga_id: null, ward_id: null, polling_unit_id: null };
const show = (more: { roles?: Role[]; scope?: Scope; area?: string; canAddWard?: boolean } = {}) =>
  render(
    <ToastProvider>
      <NewAccountForm roles={["lg_admin", "ward_admin", "leader"]} scope={lagos} area="Lagos" canAddWard canAddUnit {...more} />
    </ToastProvider>,
  );
const pick = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const sent = () => Object.fromEntries(createAccount.mock.calls.at(-1)![1]);

beforeEach(() => {
  vi.clearAllMocks();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  placesIn.mockImplementation(async (level: string) =>
    level === "lga" ? [{ id: "ikeja", name: "Ikeja" }] : level === "ward" ? [{ id: "w1", name: "Oregun" }] : [],
  );
});

describe("NewAccountForm", () => {
  it("asks for the area the role needs, and sends the caller's own with it", async () => {
    show();
    expect(screen.queryByLabelText("LGA")).toBeNull();
    pick("Role", "ward_admin");
    await screen.findByRole("option", { name: "Ikeja" });
    expect(screen.queryByLabelText("State")).toBeNull();
    pick("LGA", "ikeja");
    await screen.findByRole("option", { name: "Oregun" });
    pick("Ward", "w1");
    createAccount.mockResolvedValue({ status: "error", message: "No." });
    await press("Create account");
    expect(sent()).toMatchObject({ target_role: "ward_admin", state_id: "lagos", lga_id: "ikeja", ward_id: "w1" });
  });

  it("asks for no area when the caller's own is the one", () => {
    const unit = { state_id: "lagos", lga_id: "ikeja", ward_id: "w1", polling_unit_id: "u1" };
    show({ roles: ["leader"], scope: unit, area: "Oregun 2" });
    expect(screen.getByLabelText("Role")).toHaveValue("leader");
    expect(screen.getByText("For Oregun 2.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Polling unit")).toBeNull();
  });

  it("keeps what was typed when refused, and drops a message once its box changes", async () => {
    show();
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Bola Adekunle" } });
    createAccount.mockResolvedValue({
      status: "error",
      message: "Choose a role.\nEnter the phone number.",
      fieldErrors: { target_role: "Choose a role.", phone: "Enter the phone number." },
    });
    await press("Create account");
    expect(screen.getByText("2 things to fix")).toBeInTheDocument();
    expect(screen.getByLabelText("Full name")).toHaveValue("Bola Adekunle");
    await act(async () => pick("Role", "lg_admin"));
    expect(screen.queryByText("Choose a role.")).toBeNull();
    expect(screen.getAllByText("Enter the phone number.").length).toBeGreaterThan(0);
  });

  it("shows the password once, then clears the person and keeps the role", async () => {
    show();
    await act(async () => pick("Role", "lg_admin"));
    pick("LGA", "ikeja");
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Bola Adekunle" } });
    createAccount.mockResolvedValue({ status: "success", role: "lg_admin", email: "b@example.com", tempPassword: "pw-1" });
    await press("Create account");
    expect(screen.getByRole("heading", { name: "Bola Adekunle has an account" })).toBeInTheDocument();
    expect(screen.getByText("pw-1")).toBeInTheDocument();
    await press("Create another");
    expect(screen.queryByText("pw-1")).toBeNull();
    expect(screen.getByLabelText("Full name")).toHaveValue("");
    expect(screen.getByLabelText("Full name")).toHaveFocus();
    expect(screen.getByLabelText("LGA")).toHaveValue("ikeja");
    await press("Create account");
    await press("Done");
    expect(push).toHaveBeenCalledWith("/app/admin/team?level=lg_admin");
  });

  it("adds a missing ward and chooses it", async () => {
    show();
    await act(async () => pick("Role", "ward_admin"));
    await act(async () => pick("LGA", "ikeja"));
    await press("Not listed? Add a ward");
    fireEvent.change(screen.getByLabelText("Ward name"), { target: { value: "Alausa" } });
    addWard.mockResolvedValue({ status: "success", message: "Ward added.", createdId: "w9", createdName: "Alausa" });
    await press("Add ward");
    expect(Object.fromEntries(addWard.mock.calls[0][1])).toEqual({ lga_id: "ikeja", name: "Alausa" });
    expect(screen.getByLabelText("Ward")).toHaveValue("w9");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("forgets a ward from the old LGA, even when it was changed under another role", async () => {
    placesIn.mockImplementation(async (level: string, inside: string) =>
      level === "lga"
        ? [{ id: "ikeja", name: "Ikeja" }, { id: "epe", name: "Epe" }]
        : [{ id: `${level}-${inside}`, name: `${level} in ${inside}` }],
    );
    show();
    await act(async () => pick("Role", "leader"));
    await act(async () => pick("LGA", "ikeja"));
    await act(async () => pick("Ward", "ward-ikeja"));
    await act(async () => pick("Polling unit", "polling_unit-ward-ikeja"));
    await act(async () => pick("Role", "lg_admin"));
    await act(async () => pick("LGA", "epe"));
    await act(async () => pick("Role", "leader"));
    expect(screen.getByLabelText("Ward")).toHaveValue("");
    expect(screen.getByLabelText("Polling unit")).toBeDisabled();
    createAccount.mockResolvedValue({ status: "error", message: "No." });
    await press("Create account");
    expect(sent()).toMatchObject({ lga_id: "epe", ward_id: "" });
    expect(sent()).not.toHaveProperty("polling_unit_id");
  });

  it("looks at the list again when the ward turns out to exist", async () => {
    show();
    await act(async () => pick("Role", "ward_admin"));
    await act(async () => pick("LGA", "ikeja"));
    placesIn.mockResolvedValue([{ id: "w1", name: "Oregun" }, { id: "w2", name: "Alausa" }]);
    await press("Not listed? Add a ward");
    addWard.mockResolvedValue({ status: "error", message: "“Alausa” already exists in this LGA.", fieldErrors: { name: "Already exists." } });
    await press("Add ward");
    await press("Cancel");
    expect(screen.getByRole("option", { name: "Alausa" })).toBeInTheDocument();
  });

  it("offers no way to add a ward to someone who may not", async () => {
    show({ canAddWard: false });
    await act(async () => pick("Role", "ward_admin"));
    await act(async () => pick("LGA", "ikeja"));
    expect(screen.queryByRole("button", { name: "Not listed? Add a ward" })).toBeNull();
  });

  it("does not say it failed when it cannot know", async () => {
    show();
    createAccount.mockRejectedValue(new Error("network"));
    await press("Create account");
    expect(screen.getByRole("alert")).toHaveTextContent("Look for them in Team before you try again");
  });
});
