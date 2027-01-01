import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DeleteAccount } from "./delete-account";

const beforeDelete = vi.hoisted(() => vi.fn());
const deleteAdminAccount = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());
vi.mock("./actions", () => ({ beforeDelete, deleteAdminAccount }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ toast }) }));

const you = { id: "me", name: "Tola Bakare", self: true };
const amaka = { id: "k", name: "Amaka Udo", place: "Oregun 2, Ikeja", self: false };
const has = (more: object) => ({ ok: true, held: 0, others: 0, voters: 0, keepers: [you, amaka], more: false, ...more });
const show = async (check: unknown) => {
  beforeDelete.mockResolvedValue(check);
  await act(async () => void render(<DeleteAccount id="x" name="Grace Eze" onClose={() => {}} />));
};
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  vi.clearAllMocks();
  deleteAdminAccount.mockResolvedValue({ ok: true });
});

describe("DeleteAccount", () => {
  it("warns first, then asks for the name, then hands the voters over", async () => {
    await show(has({ held: 8, others: 7, voters: 7 }));
    expect(screen.getByRole("heading", { name: "Grace Eze still has 7 voters" })).toBeInTheDocument();
    await press("Continue");
    expect(screen.getByText("Choose a person first.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Their voters go to"), { target: { value: "k" } });
    await press("Continue");
    expect(screen.getByText(/^Their 7 voters move to Amaka Udo\./)).toBeInTheDocument();
    expect(deleteAdminAccount).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Grace Eze" } });
    await press("Delete for good");
    const sent = deleteAdminAccount.mock.calls[0][0] as FormData;
    expect(Object.fromEntries(sent)).toEqual({ profile_id: "x", confirm_name: "Grace Eze", keeper: "k" });
    expect(toast).toHaveBeenCalledWith("Grace Eze's account was deleted. Their 7 voters moved to Amaka Udo.", "success");
  });

  it("says why only you can take voters who live outside your area", async () => {
    await show(has({ held: 3, others: 3, voters: 3, keepers: [you], outside: true }));
    expect(screen.getByText(/^Some of them live outside your area/)).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Amaka/ })).toBeNull();
  });

  it("goes straight to the name when nobody is registered under them", async () => {
    await show(has({ keepers: [] }));
    expect(screen.getByRole("heading", { name: "Delete Grace Eze's account for good?" })).toBeInTheDocument();
    expect(screen.queryByText(/\bmoves? to\b/)).not.toBeInTheDocument();
  });

  it("does not warn about their own membership, but says who looks after it", async () => {
    await show(has({ held: 1 }));
    expect(screen.getByText(/^Their own membership stays, and you will look after it\./)).toBeInTheDocument();
  });

  it("asks who keeps the records when the person deleting cannot", async () => {
    await show(has({ held: 1, keepers: [amaka] }));
    expect(screen.getByLabelText("Their records go to")).toBeInTheDocument();
  });

  it("stops when nobody can take the voters", async () => {
    await show(has({ held: 3, others: 3, voters: 3, keepers: [] }));
    expect(screen.getByRole("alert")).toHaveTextContent("Grace Eze still has voters, and there is nobody to take them yet");
    expect(screen.queryByRole("button", { name: /Delete/ })).not.toBeInTheDocument();
  });

  it("says why when it cannot be checked", async () => {
    await show({ ok: false, message: "Could not check." });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not check.");
  });
});
