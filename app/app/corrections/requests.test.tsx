import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Requests, type CorrectionRow } from "./requests";

const review = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());
const at = vi.hoisted(() => ({ id: null as string | null }));
vi.mock("../members/detail-actions", () => ({ reviewChangeRequest: review }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(at.id ? { id: at.id } : {}) }));

const row = (id: string, more: Partial<CorrectionRow> = {}): CorrectionRow => ({
  id,
  memberId: `m-${id}`,
  name: `Person ${id}`,
  number: `TWM-${id}`,
  place: "Epe, Lagos",
  field: "Email",
  now: "old@example.com",
  want: "new@example.com",
  reason: null,
  asked: "2026-12-30T09:00:00Z",
  status: "pending",
  canBeTold: true,
  ...more,
});
const ui = (rows: CorrectionRow[], waitingFor: string | null = null) => (
  <Requests rows={rows} query={{}} top={<h1>Requests</h1>} bottom={null} noun="voter" waitingFor={waitingFor} deciders="a State Coordinator or above" />
);
const pane = () => within(screen.getByRole("region"));

beforeEach(() => {
  vi.clearAllMocks();
  at.id = null;
});

describe("Requests", () => {
  it("opens on the first one, with what is on record beside what was asked for", () => {
    render(ui([row("a"), row("b")]));
    expect(pane().getByRole("heading", { name: "Person a" })).toBeInTheDocument();
    expect(pane().getByText("old@example.com")).toBeInTheDocument();
    expect(pane().getByText("new@example.com")).toBeInTheDocument();
  });

  it("says a missing detail is not on record", () => {
    render(ui([row("a", { now: null })]));
    expect(pane().getByText("Not on record")).toBeInTheDocument();
  });

  it("does not show what is on record now for one decided earlier", () => {
    render(ui([row("a", { status: "approved", now: undefined })]));
    expect(pane().queryByText("Now")).not.toBeInTheDocument();
    expect(pane().queryByRole("button", { name: /Apply/ })).not.toBeInTheDocument();
  });

  it("only lets someone look when another role decides", () => {
    render(ui([row("a")], "a State Coordinator"));
    expect(pane().getByText("Waiting for a State Coordinator")).toBeInTheDocument();
    expect(pane().queryByRole("button", { name: /Apply|Decline/ })).not.toBeInTheDocument();
  });

  it("keeps the request open and says why when it is refused", async () => {
    review.mockResolvedValue({ ok: false, message: "Someone else already uses this email." });
    render(ui([row("a")]));
    await act(async () => fireEvent.click(pane().getByRole("button", { name: /Apply change/ })));
    expect(pane().getByRole("alert")).toHaveTextContent("Not appliedSomeone else already uses this email.");
    expect(toast).not.toHaveBeenCalled();
  });

  it("moves to the next one after a decision, not back to the first", async () => {
    review.mockResolvedValue({ ok: true, told: true });
    at.id = "b";
    const { rerender } = render(ui([row("a"), row("b"), row("c")]));
    await act(async () => fireEvent.click(pane().getByRole("button", { name: /Decline/ })));
    expect(toast).toHaveBeenCalledWith("Declined. Person b has been told.", "success");
    at.id = null;
    rerender(ui([row("a"), row("c")]));
    expect(pane().getByRole("heading", { name: "Person c" })).toBeInTheDocument();
  });

  it.each([
    [true, "Email updated for Person a. They sign in with it from now on.", "success"],
    [false, "Email updated for Person a. Their sign-in email could not be changed, so they still use the old one.", "error"],
  ])("says whether the sign-in email changed (%s)", async (signIn, message, kind) => {
    review.mockResolvedValue({ ok: true, told: true, signIn });
    render(ui([row("a")]));
    await act(async () => fireEvent.click(pane().getByRole("button", { name: /Apply change/ })));
    expect(toast).toHaveBeenCalledWith(message, kind);
  });

  it("does not claim to have told someone with no login", async () => {
    review.mockResolvedValue({ ok: true, told: false });
    render(ui([row("a", { canBeTold: false })]));
    await act(async () => fireEvent.click(pane().getByRole("button", { name: /Decline/ })));
    expect(toast).toHaveBeenCalledWith("Declined.", "success");
  });

  it("says a refusal aloud when they have opened another request meanwhile", async () => {
    let answer!: (r: unknown) => void;
    review.mockReturnValue(new Promise((done) => (answer = done)));
    at.id = "a";
    const { rerender } = render(ui([row("a"), row("b")]));
    await act(async () => fireEvent.click(pane().getByRole("button", { name: /Apply change/ })));
    at.id = "b";
    rerender(ui([row("a"), row("b")]));
    await act(async () => answer({ ok: false, message: "Someone else already uses this email." }));
    expect(toast).toHaveBeenCalledWith(
      "Not applied: Email for Person a. Someone else already uses this email.",
      "error",
    );
    expect(pane().queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does not say it failed when no answer came back", async () => {
    review.mockRejectedValue(new Error("offline"));
    render(ui([row("a")]));
    await act(async () => fireEvent.click(pane().getByRole("button", { name: /Apply change/ })));
    expect(pane().getByRole("alert")).toHaveTextContent("Not confirmedReload the page to see whether it was saved.");
  });
});
