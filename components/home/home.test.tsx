import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CopyButton } from "@/components/ui/copy-button";
import { ToastProvider } from "@/components/ui/toast";
import { BackedCandidates } from "./backed-candidates";
import { countOf, type OwnMember } from "./data";
import { NewestPeople } from "./newest-people";
import { SummaryStrip, membershipItem } from "./summary-strip";

const me = { id: "m1", membership_number: "TWM-LA-IKJ-000012", status: "active" } as OwnMember;

describe("countOf", () => {
  it("returns null, never 0, when a count could not be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await countOf("x", Promise.resolve({ count: null, error: { code: "XX000" } }))).toBeNull();
    expect(await countOf("x", Promise.resolve({ count: 3, error: null }))).toBe(3);
    log.mockRestore();
  });
});

describe("membership on the home page", () => {
  it("offers the card only while the membership is active", () => {
    const { rerender } = render(<SummaryStrip items={membershipItem(me)} />);
    expect(screen.getAllByRole("link", { name: "Download card" })[0]).toHaveAttribute("href", "/app/members/m1/card");
    rerender(<SummaryStrip items={membershipItem({ ...me, status: "frozen" })} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText(", paused")).toBeInTheDocument();
  });
});

describe("NewestPeople", () => {
  const props = { noun: "voter", seeAll: "See all 7", show: "status", emptyText: "Register your first voter." } as const;
  it("does not call a failed read empty", () => {
    const { rerender } = render(<NewestPeople {...props} people={null} />);
    expect(screen.getByText(/could not be loaded/)).toBeInTheDocument();
    expect(screen.queryByText("No voters yet")).toBeNull();
    rerender(<NewestPeople {...props} people={[]} />);
    expect(screen.getByText("No voters yet")).toBeInTheDocument();
  });
});

describe("BackedCandidates", () => {
  it("links each person to their seat, and says so when nobody is backed", () => {
    const { rerender } = render(
      <BackedCandidates
        candidates={[{ id: "c", name: "Funmi Alade", office: "Councillor", officeKey: "councillor", party: null, photoUrl: null }]}
      />,
    );
    expect(screen.getByRole("link", { name: "Funmi Alade" })).toHaveAttribute("href", "/app/vote#councillor");
    rerender(<BackedCandidates candidates={[]} />);
    expect(screen.getByText(/has not backed anyone/)).toBeInTheDocument();
    rerender(<BackedCandidates candidates={null} />);
    expect(screen.getByText(/could not be loaded/)).toBeInTheDocument();
  });
});

describe("CopyButton", () => {
  afterEach(() => vi.unstubAllGlobals());
  const press = async (writeText: () => Promise<void>) => {
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(
      <ToastProvider>
        <CopyButton value="KTR" what="leader code" />
      </ToastProvider>,
    );
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy leader code" })));
  };
  it("says copied", async () => {
    await press(() => Promise.resolve());
    expect(screen.getByText("Copied leader code.")).toBeInTheDocument();
  });
  it("never claims it copied when the browser refused", async () => {
    await press(() => Promise.reject(new Error("no")));
    expect(screen.queryByText("Copied")).toBeNull();
    expect(screen.getByText(/Could not copy/)).toBeInTheDocument();
  });
});
