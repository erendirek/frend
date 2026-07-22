import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useToastStore } from "../store/toastStore";
import Toaster from "./Toaster";

beforeEach(() => {
  useToastStore.setState({ toasts: [] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Toaster", () => {
  it("renders nothing when there are no toasts", () => {
    render(<Toaster />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("renders a toast's title when the store has one", () => {
    render(<Toaster />);

    act(() => {
      useToastStore.getState().addToast("Guild renamed", "success");
    });

    expect(screen.getByText("Guild renamed")).toBeInTheDocument();
  });

  it("renders multiple toasts", () => {
    render(<Toaster />);

    act(() => {
      useToastStore.getState().addToast("First", "success");
      useToastStore.getState().addToast("Second", "error");
    });

    expect(screen.getByText("First")).toBeInTheDocument();
    expect(screen.getByText("Second")).toBeInTheDocument();
  });

  it("removes the toast from the store after it auto-dismisses", async () => {
    vi.useFakeTimers();
    render(<Toaster />);

    act(() => {
      useToastStore.getState().addToast("Guild renamed", "success");
    });
    expect(useToastStore.getState().toasts).toHaveLength(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(4500);
    });

    expect(useToastStore.getState().toasts).toHaveLength(0);
  });
});
