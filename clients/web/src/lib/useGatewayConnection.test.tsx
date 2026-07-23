import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "../store/authStore";
import { useChatUiStore } from "../store/chatUiStore";
import { toast } from "./toast";
import { useGatewayConnection } from "./useGatewayConnection";

vi.mock("./toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  sent: string[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.closed = true;
    this.onclose?.();
  }

  triggerOpen() {
    this.onopen?.();
  }

  triggerMessage(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) } as MessageEvent);
  }
}

function lastSocket() {
  return FakeWebSocket.instances[FakeWebSocket.instances.length - 1];
}

function sentOps(socket: FakeWebSocket) {
  return socket.sent.map((raw) => JSON.parse(raw));
}

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient();
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  FakeWebSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeWebSocket);
  useAuthStore.setState({ accessToken: null, refreshToken: null });
  useChatUiStore.setState({
    selectedGuildId: null,
    selectedChannelId: null,
    drafts: {},
    isCreateGuildModalOpen: false,
    isCreateChannelModalOpen: false,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useGatewayConnection", () => {
  it("does not connect when there is no access token", () => {
    renderHook(() => useGatewayConnection(), { wrapper });

    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it("connects and identifies once an access token is present", async () => {
    useAuthStore.setState({ accessToken: "token-1", refreshToken: "refresh-1" });

    renderHook(() => useGatewayConnection(), { wrapper });

    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    lastSocket().triggerOpen();

    expect(sentOps(lastSocket())).toEqual([{ op: "IDENTIFY", d: { token: "token-1" } }]);
  });

  it("reports status transitioning to open on READY", async () => {
    useAuthStore.setState({ accessToken: "token-1", refreshToken: "refresh-1" });

    const { result } = renderHook(() => useGatewayConnection(), { wrapper });
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));

    act(() => {
      lastSocket().triggerOpen();
      lastSocket().triggerMessage({ op: "READY", d: { user_id: "user-1" } });
    });

    await waitFor(() => expect(result.current.status).toBe("open"));
  });

  it("subscribes to the selected channel and resubscribes when it changes", async () => {
    useAuthStore.setState({ accessToken: "token-1", refreshToken: "refresh-1" });

    renderHook(() => useGatewayConnection(), { wrapper });
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    act(() => {
      lastSocket().triggerOpen();
      lastSocket().triggerMessage({ op: "READY", d: { user_id: "user-1" } });
    });

    act(() => {
      useChatUiStore.getState().selectGuild("guild-1");
      useChatUiStore.getState().selectChannel("channel-1");
    });

    await waitFor(() =>
      expect(sentOps(lastSocket())).toContainEqual({
        op: "SUBSCRIBE",
        d: { channel_id: "channel-1" },
      }),
    );

    act(() => {
      useChatUiStore.getState().selectChannel("channel-2");
    });

    await waitFor(() =>
      expect(sentOps(lastSocket())).toContainEqual({
        op: "UNSUBSCRIBE",
        d: { channel_id: "channel-1" },
      }),
    );
    expect(sentOps(lastSocket())).toContainEqual({
      op: "SUBSCRIBE",
      d: { channel_id: "channel-2" },
    });
  });

  it("toasts and clears tokens when an auth ERROR arrives before READY", async () => {
    useAuthStore.setState({ accessToken: "bad-token", refreshToken: "refresh-1" });

    renderHook(() => useGatewayConnection(), { wrapper });
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));

    act(() => {
      lastSocket().triggerOpen();
      lastSocket().triggerMessage({ op: "ERROR", d: { message: "invalid or expired token" } });
    });

    expect(toast.error).toHaveBeenCalledWith("Session expired — please log in again.");
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it("disconnects the socket when the component unmounts", async () => {
    useAuthStore.setState({ accessToken: "token-1", refreshToken: "refresh-1" });

    const { unmount } = renderHook(() => useGatewayConnection(), { wrapper });
    await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
    lastSocket().triggerOpen();

    unmount();

    expect(lastSocket().closed).toBe(true);
  });
});
