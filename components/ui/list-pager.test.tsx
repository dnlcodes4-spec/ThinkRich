import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ListPager, parseShown } from "./list-pager";

const base = { basePath: "/app/members", params: { q: "ada" }, page: 1, shown: 50, rows: 50, total: 4211, hasMore: true };

describe("ListPager", () => {
  it("says where you are and keeps the filters", () => {
    render(<ListPager {...base} page={2} />);
    expect(screen.getByRole("status")).toHaveTextContent("51 to 100 of 4,211");
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute("href", "/app/members?q=ada&page=3");
    expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute("href", "/app/members?q=ada");
  });
  it("adds the next fifty on a phone, and steps past all of them on a computer", () => {
    render(<ListPager {...base} shown={100} rows={100} />);
    expect(screen.getByRole("link", { name: "Show 50 more" })).toHaveAttribute("href", "/app/members?q=ada&show=150");
    expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute("href", "/app/members?q=ada&page=3");
  });
  it("offers only what is left", () => {
    render(<ListPager {...base} total={62} />);
    expect(screen.getByRole("link", { name: "Show 12 more" })).toBeInTheDocument();
  });
  it("has no buttons when everything fits, and no total it could not read", () => {
    render(<ListPager {...base} rows={7} total={null} hasMore={false} />);
    expect(screen.getByRole("status")).toHaveTextContent(/^1 to 7$/);
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("parseShown", () => {
  it.each([[undefined, 50], ["100", 100], ["61", 100], ["99999", 500], ["-5", 50], ["x", 50]])("%s is %i", (raw, n) => {
    expect(parseShown(raw)).toBe(n);
  });
});
