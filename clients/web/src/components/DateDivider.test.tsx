import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import DateDivider from "./DateDivider";

describe("DateDivider", () => {
  it("renders the given label", () => {
    render(<DateDivider label="Yesterday" />);

    expect(screen.getByText("Yesterday")).toBeInTheDocument();
  });
});
