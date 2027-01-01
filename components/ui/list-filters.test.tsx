import { act, fireEvent, render, screen } from "@testing-library/react";
import { Suspense, use, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FilterRow, ListFilters } from "./list-filters";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/components/app-shell/nav-progress", () => ({ startNavProgress: vi.fn() }));

const setup = (params: Record<string, string> = {}) => (
  <ListFilters
    basePath="/app/members"
    params={params}
    searchLabel="Name or membership number"
    selects={[
      { name: "lga", label: "LGA", any: "All LGAs", options: [{ value: "1", label: "Epe" }, { value: "2", label: "Ikeja" }], resets: ["ward"] },
    ]}
    toggles={[{ name: "filter", value: "no-email", label: "No email on file", count: 23 }]}
    active={Object.keys(params).length}
  >
    <FilterRow />
  </ListFilters>
);
// A page that never arrives: the router call suspends, as a slow page does, so the
// list on screen stays the old one.
const never = new Promise<never>(() => {});
function SlowPage() {
  const [leaving, setLeaving] = useState(false);
  router.push.mockImplementation(() => setLeaving(true));
  router.replace.mockImplementation(() => setLeaving(true));
  if (leaving) use(never);
  return null;
}
const pendingSetup = (params: Record<string, string> = {}) => (
  <>
    {setup(params)}
    <Suspense>
      <SlowPage />
    </Suspense>
  </>
);
const box = () => screen.getByLabelText("Name or membership number");
const type = (value: string) => {
  fireEvent.change(box(), { target: { value } });
  act(() => vi.advanceTimersByTime(500));
};

beforeEach(() => {
  vi.useFakeTimers();
  router.push.mockReset();
  router.replace.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("ListFilters", () => {
  it("drops the ward when the LGA changes, and the page number with it", () => {
    render(setup({ lga: "1", ward: "9", q: "ada" }));
    fireEvent.change(screen.getByLabelText("LGA"), { target: { value: "2" } });
    expect(router.push).toHaveBeenCalledWith("/app/members?lga=2&q=ada", { scroll: false });
  });

  it("keeps the other filters when a quick filter is switched on, and off again", () => {
    const { rerender } = render(setup({ lga: "1" }));
    fireEvent.click(screen.getByRole("button", { name: /No email/ }));
    expect(router.push).toHaveBeenLastCalledWith("/app/members?lga=1&filter=no-email", { scroll: false });
    rerender(setup({ lga: "1", filter: "no-email" }));
    fireEvent.click(screen.getByRole("button", { name: /No email/, pressed: true }));
    expect(router.push).toHaveBeenLastCalledWith("/app/members?lga=1", { scroll: false });
  });

  it("does not put back an older search over newer typing", () => {
    const { rerender } = render(pendingSetup());
    type("ad");
    fireEvent.change(box(), { target: { value: "ada" } });
    rerender(pendingSetup({ q: "ad" }));
    expect(box()).toHaveValue("ada");
  });

  it("follows the address when the search changed elsewhere, such as with Back", () => {
    const { rerender } = render(setup({ q: "ada" }));
    rerender(setup());
    expect(box()).toHaveValue("");
  });

  it("undoes a choice before the new list has arrived", () => {
    render(pendingSetup());
    fireEvent.click(screen.getByRole("button", { name: /No email/ }));
    fireEvent.click(screen.getByRole("button", { name: /No email/ }));
    expect(router.push.mock.calls.map(([to]) => to)).toEqual(["/app/members?filter=no-email", "/app/members"]);
  });

  it("empties the search before the first answer has arrived", () => {
    render(pendingSetup());
    type("ad");
    type("");
    expect(router.replace.mock.calls.map(([to]) => to)).toEqual(["/app/members?q=ad", "/app/members"]);
    expect(box()).toHaveValue("");
  });

  it("asks for nothing when nothing changed", () => {
    render(setup({ q: "ada" }));
    type("ada ");
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("keeps what is not a filter when the filters are cleared", () => {
    render(
      <ListFilters basePath="/t" params={{ level: "leader", q: "ada" }} keep={{ level: "leader" }} searchLabel="Name" selects={[]} toggles={[]} active={1}>
        <FilterRow />
      </ListFilters>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(router.push).toHaveBeenCalledWith("/t?level=leader", { scroll: false });
  });
});
