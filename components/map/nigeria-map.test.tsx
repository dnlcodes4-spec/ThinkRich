import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NigeriaMap, type StateDatum } from "./nigeria-map";

// The shapes join to the data on `states.code`. Two cases the old name join got
// wrong or only got right through an alias: Kebbi (ISO says KE, our code is KB)
// and the FCT (the boundary source calls it "Abuja Federal Capital Territory").
const data: StateDatum[] = [
  { code: "KB", name: "Kebbi", members: 4, leaders: 1, active: true },
  { code: "FC", name: "Federal Capital Territory", members: 2, leaders: 0, active: false },
  { code: "LA", name: "Lagos", members: 0, leaders: 0, active: false },
];

describe("NigeriaMap", () => {
  it("joins shapes to data by state code and labels them with the database name", () => {
    render(<NigeriaMap data={data} />);
    expect(screen.getByRole("button", { name: "Kebbi: 4 members, 1 leader" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Federal Capital Territory: 2 members, 0 leaders" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lagos: 0 members, 0 leaders" })).toBeInTheDocument();
    // Every one of the 37 shapes is drawn, matched or not.
    expect(screen.getAllByRole("button", { pressed: false })).toHaveLength(37);
  });

  it("shows the selected state's numbers in the side panel", () => {
    render(<NigeriaMap data={data} />);
    fireEvent.click(screen.getByRole("button", { name: "Kebbi: 4 members, 1 leader" }));
    expect(screen.getByRole("button", { name: "Kebbi: 4 members, 1 leader" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Active")).toBeInTheDocument();
  });
});
