import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import ConnectionStatus from "./ConnectionStatus";

describe("ConnectionStatus", () => {
  it.each([
    ["idle", "Idle"],
    ["connecting", "Connecting…"],
    ["open", "Connected"],
    ["reconnecting", "Reconnecting…"],
    ["closed", "Disconnected"],
  ] as const)("renders the label for status %s", (status, label) => {
    render(<ConnectionStatus status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
