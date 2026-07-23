import { beforeEach, describe, expect, it } from "vitest";

import { useToastStore } from "./toastStore";

beforeEach(() => {
  useToastStore.setState({ toasts: [] });
});

describe("useToastStore", () => {
  it("starts with no toasts", () => {
    expect(useToastStore.getState().toasts).toEqual([]);
  });

  it("addToast appends a toast with a generated id", () => {
    useToastStore.getState().addToast("Guild renamed", "success");

    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({ title: "Guild renamed", variant: "success" });
    expect(toasts[0].id).toBeTruthy();
  });

  it("addToast keeps existing toasts and appends in order", () => {
    useToastStore.getState().addToast("First", "success");
    useToastStore.getState().addToast("Second", "error");

    const { toasts } = useToastStore.getState();
    expect(toasts.map((t) => t.title)).toEqual(["First", "Second"]);
  });

  it("removeToast removes only the matching toast by id", () => {
    useToastStore.getState().addToast("First", "success");
    useToastStore.getState().addToast("Second", "error");
    const [first, second] = useToastStore.getState().toasts;

    useToastStore.getState().removeToast(first.id);

    expect(useToastStore.getState().toasts).toEqual([second]);
  });
});
