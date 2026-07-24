import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiClient } from "./apiClient";
import { useJoinVoice } from "./useJoinVoice";

vi.mock("./apiClient", () => ({
  apiClient: { POST: vi.fn() },
}));

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
});

describe("useJoinVoice", () => {
  it("requests a voice token for the given channel", async () => {
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: {
        voice_token: "vt-1",
        media_url: "ws://localhost:7880/voice",
        ice_servers: ["stun:stun.l.google.com:19302"],
      },
      error: undefined,
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useJoinVoice("channel-1"), { wrapper });
    result.current.mutate();

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiClient.POST).toHaveBeenCalledWith(
      "/channels/{channel_id}/voice/join",
      {
        params: { path: { channel_id: "channel-1" } },
      },
    );
    expect(result.current.data).toEqual({
      voice_token: "vt-1",
      media_url: "ws://localhost:7880/voice",
      ice_servers: ["stun:stun.l.google.com:19302"],
    });
  });

  it("surfaces an error when the request fails", async () => {
    vi.mocked(apiClient.POST).mockResolvedValue({
      data: undefined,
      error: { message: "not a voice channel" },
      response: new Response(),
    } as never);

    const { result } = renderHook(() => useJoinVoice("channel-1"), { wrapper });
    result.current.mutate();

    await waitFor(() => expect(result.current.isError).toBe(true));
  });
});
