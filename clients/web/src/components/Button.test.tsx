import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import Button from "./Button";

describe("Button", () => {
  it("defaults to type=button so it never accidentally submits a form", () => {
    render(<Button>Click me</Button>);

    expect(screen.getByRole("button", { name: "Click me" })).toHaveAttribute(
      "type",
      "button",
    );
  });

  it("respects an explicit type", () => {
    render(<Button type="submit">Save</Button>);

    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("type", "submit");
  });

  it("calls onClick when clicked", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(<Button onClick={onClick}>Click me</Button>);

    await user.click(screen.getByRole("button", { name: "Click me" }));

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("is disabled when the disabled prop is set", () => {
    render(<Button disabled>Click me</Button>);

    expect(screen.getByRole("button", { name: "Click me" })).toBeDisabled();
  });

  it("applies the primary variant by default", () => {
    render(<Button>Click me</Button>);

    expect(screen.getByRole("button", { name: "Click me" }).className).toContain("bg-accent");
  });

  it("applies the destructive-link variant", () => {
    render(<Button variant="destructive-link">Delete guild</Button>);

    expect(screen.getByRole("button", { name: "Delete guild" }).className).toContain(
      "text-danger-text",
    );
  });

  it("merges a custom className with the variant classes", () => {
    render(<Button className="self-end">Click me</Button>);

    const button = screen.getByRole("button", { name: "Click me" });
    expect(button.className).toContain("self-end");
    expect(button.className).toContain("bg-accent");
  });
});
