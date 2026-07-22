import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import Modal from "./Modal";

describe("Modal", () => {
  it("renders nothing when closed", () => {
    render(
      <Modal open={false} onClose={vi.fn()} title="Test modal">
        <p>Content</p>
      </Modal>,
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders the dialog with its title and children when open", () => {
    render(
      <Modal open onClose={vi.fn()} title="Test modal">
        <p>Content</p>
      </Modal>,
    );

    expect(screen.getByRole("dialog", { name: "Test modal" })).toBeInTheDocument();
    expect(screen.getByText("Content")).toBeInTheDocument();
  });

  it("calls onClose when Escape is pressed", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Modal open onClose={onClose} title="Test modal">
        <p>Content</p>
      </Modal>,
    );

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("calls onClose when clicking outside the content", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <Modal open onClose={onClose} title="Test modal">
        <p>Content</p>
      </Modal>,
    );

    await user.click(screen.getByTestId("modal-overlay"));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("moves focus into the dialog content when opened", () => {
    render(
      <Modal open onClose={vi.fn()} title="Test modal">
        <button>Inside</button>
      </Modal>,
    );

    expect(screen.getByRole("dialog")).toContainElement(document.activeElement as HTMLElement);
  });
});
