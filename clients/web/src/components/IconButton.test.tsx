import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import IconButton from "./IconButton";

describe("IconButton", () => {
  it("is reachable by its required aria-label", () => {
    render(
      <IconButton aria-label="Create guild">
        <svg />
      </IconButton>,
    );

    expect(screen.getByRole("button", { name: "Create guild" })).toBeInTheDocument();
  });

  it("defaults to type=button", () => {
    render(<IconButton aria-label="Create guild" />);

    expect(screen.getByRole("button", { name: "Create guild" })).toHaveAttribute(
      "type",
      "button",
    );
  });

  it("calls onClick when clicked", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<IconButton aria-label="Create guild" onClick={onClick} />);

    await user.click(screen.getByRole("button", { name: "Create guild" }));

    expect(onClick).toHaveBeenCalledOnce();
  });
});
