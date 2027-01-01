import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NigeriaMap, type StateDatum } from "./nigeria-map";

// The shapes join to the data on `states.code`. Two cases a name join gets
// wrong: Kebbi (ISO says KE, our code is KB) and the FCT (the boundary source
// calls it "Abuja Federal Capital Territory").
const data: StateDatum[] = [
  { id: "s-kb", code: "KB", name: "Kebbi", members: 4, leaders: 1, active: true },
  { id: "s-fc", code: "FC", name: "Federal Capital Territory", members: 2, leaders: 0, active: false },
  { id: "s-la", code: "LA", name: "Lagos", members: 0, leaders: 0, active: false },
];
const shape = (c: HTMLElement, code: string) => c.querySelector(`[data-state="${code}"]`)!;

describe("NigeriaMap", () => {
  it("draws all 37 states and shades them by state code", () => {
    const { container } = render(<NigeriaMap data={data} />);
    expect(container.querySelectorAll("[data-state]")).toHaveLength(37);
    expect(shape(container, "KB")).toHaveAttribute("fill", "var(--map-5)");
    expect(shape(container, "FC")).toHaveAttribute("fill", "var(--map-3)");
    expect(shape(container, "LA")).toHaveAttribute("fill", "var(--map-none)");
  });

  it("starts on the state with the most people", () => {
    render(<NigeriaMap data={data} />);
    expect(screen.getByRole("status")).toHaveTextContent("Kebbi: 4 people, 1 leader. Open for registration.");
    expect(screen.getByRole("link", { name: "See voters in Kebbi" })).toHaveAttribute("href", "/app/members?state=s-kb");
  });

  it("picks a state from the table or from the map", () => {
    const { container } = render(<NigeriaMap data={data} />);
    fireEvent.click(screen.getByRole("button", { name: "Federal Capital Territory" }));
    expect(screen.getByRole("status")).toHaveTextContent("Federal Capital Territory: 2 people, 0 leaders. Closed");
    fireEvent.click(shape(container, "LA"));
    expect(screen.getByRole("status")).toHaveTextContent("Lagos: 0 people");
  });

  it("folds states with nobody into one row until asked for all", () => {
    render(<NigeriaMap data={data} />);
    const table = screen.getByRole("table");
    expect(within(table).queryByText("Lagos")).toBeNull();
    expect(within(table).getAllByText("1 other state").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "See all states" }));
    expect(within(table).getByText("Lagos")).toBeInTheDocument();
    expect(within(table).queryByText("1 other state")).toBeNull();
  });
});
