import { StrictMode } from "react";
import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Modal } from "./modal";

describe("Modal", () => {
  it("is named by its title and described by its text", () => {
    render(
      <Modal onClose={() => {}} title="Pause Ada's account?" description="They cannot sign in.">
        <button>Cancel</button>
      </Modal>,
    );
    const dialog = screen.getByRole("dialog", { name: "Pause Ada's account?" });
    expect(dialog).toHaveAccessibleDescription("They cannot sign in.");
  });

  it("tells its owner when the browser closes it, but not when it is taken away", async () => {
    const onClose = vi.fn();
    const { unmount } = render(<Modal onClose={onClose} title="T">x</Modal>);
    (screen.getByRole("dialog") as HTMLDialogElement).close();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    unmount();
    await Promise.resolve();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("stays open when React mounts it twice in development", async () => {
    const onClose = vi.fn();
    render(
      <StrictMode>
        <Modal onClose={onClose} title="T">x</Modal>
      </StrictMode>,
    );
    await new Promise((r) => setTimeout(r, 0));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it.each([
    ["an ordinary pop-up", {}, false],
    ["one that is working", { busy: true }, true],
    ["one showing something once", { persistent: true }, true],
  ])("Esc on %s", (_, props, blocked) => {
    render(<Modal onClose={() => {}} title="T" {...props}>x</Modal>);
    // fireEvent returns false when the default (closing) was prevented.
    const allowed = fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
    expect(allowed).toBe(!blocked);
  });

  it.each([{ busy: true }, { persistent: true }])("opens again when the browser closes it anyway: %o", async (props) => {
    const onClose = vi.fn();
    render(<Modal onClose={onClose} title="T" {...props}>x</Modal>);
    const dialog = screen.getByRole("dialog") as HTMLDialogElement;
    // Chrome does this after a few presses of Esc, without asking.
    dialog.close();
    await waitFor(() => expect(dialog.open).toBe(true));
    await new Promise((r) => setTimeout(r, 0));
    expect(dialog.open).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });
});
