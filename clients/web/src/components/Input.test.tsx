import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import Input from "./Input";

describe("Input", () => {
  it("renders with a label, value, and forwards onChange", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <>
        <label htmlFor="name">Name</label>
        <Input id="name" value="" onChange={onChange} placeholder="Guild name" />
      </>,
    );

    const input = screen.getByLabelText("Name");
    expect(input).toHaveAttribute("placeholder", "Guild name");

    await user.type(input, "a");
    expect(onChange).toHaveBeenCalled();
  });
});
