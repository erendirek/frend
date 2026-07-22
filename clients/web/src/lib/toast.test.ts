import { beforeEach, describe, expect, it } from "vitest";

import { useToastStore } from "../store/toastStore";
import { toast } from "./toast";

beforeEach(() => {
  useToastStore.setState({ toasts: [] });
});

describe("toast", () => {
  it("success adds a success toast to the store", () => {
    toast.success("Guild renamed");

    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({ title: "Guild renamed", variant: "success" });
  });

  it("error adds an error toast to the store", () => {
    toast.error("Something went wrong");

    const { toasts } = useToastStore.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({ title: "Something went wrong", variant: "error" });
  });
});
