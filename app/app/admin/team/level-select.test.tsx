import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LevelSelect } from "./level-select";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

describe("LevelSelect", () => {
  it("shows the current level and opens the one chosen", async () => {
    render(
      <LevelSelect
        current="state_admin"
        levels={[
          { value: "state_admin", label: "State Coordinators" },
          { value: "leader", label: "Leaders" },
        ]}
      />,
    );
    const select = screen.getByRole("combobox", { name: "Show" });
    expect(select).toHaveValue("state_admin");
    await userEvent.selectOptions(select, "Leaders");
    expect(push).toHaveBeenCalledWith("/app/admin/team?level=leader");
  });
});
