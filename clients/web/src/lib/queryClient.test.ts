import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "./toast";

vi.mock("./toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createQueryClient", () => {
  it("does not toast when a query fails before ever having data", async () => {
    const { createQueryClient } = await import("./queryClient");
    const client = createQueryClient();

    await client
      .fetchQuery({ queryKey: ["k1"], queryFn: () => Promise.reject(new Error("boom")) })
      .catch(() => {});

    expect(toast.error).not.toHaveBeenCalled();
  });

  it("toasts when a query that already had data fails again in the background", async () => {
    const { createQueryClient } = await import("./queryClient");
    const client = createQueryClient();

    await client.fetchQuery({ queryKey: ["k2"], queryFn: () => Promise.resolve("ok") });
    await client
      .fetchQuery({ queryKey: ["k2"], queryFn: () => Promise.reject(new Error("boom")) })
      .catch(() => {});

    expect(toast.error).toHaveBeenCalledWith("Something went wrong loading the latest data.");
  });
});
