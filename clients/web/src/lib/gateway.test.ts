import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Gateway } from "./gateway";

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];

  sent: string[] = [];
  closeCodes: (number | undefined)[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close(code?: number) {
    this.closeCodes.push(code);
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

beforeEach(() => {
  FakeWebSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeWebSocket);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Gateway", () => {
  it("sends IDENTIFY as soon as the socket opens", () => {
    const gateway = new Gateway(
      new QueryClient(),
      "ws://localhost/gateway",
      vi.fn(),
    );
    gateway.connect("token-1");

    lastSocket().triggerOpen();

    expect(sentOps(lastSocket())).toEqual([
      { op: "IDENTIFY", d: { token: "token-1" } },
    ]);
  });

  it("marks the connection open on READY and subscribes to a pending channel", () => {
    const gateway = new Gateway(
      new QueryClient(),
      "ws://localhost/gateway",
      vi.fn(),
    );
    const statuses: string[] = [];
    gateway.onStatusChange((status) => statuses.push(status));

    gateway.connect("token-1");
    gateway.subscribeToChannel("channel-1");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({ op: "READY", d: { user_id: "user-1" } });

    expect(gateway.getStatus()).toBe("open");
    expect(statuses).toContain("open");
    expect(sentOps(lastSocket())).toContainEqual({
      op: "SUBSCRIBE",
      d: { channel_id: "channel-1" },
    });
  });

  it("prepends a MESSAGE_CREATE event into an existing messages cache entry", () => {
    const queryClient = new QueryClient();
    const key = ["channels", "channel-1", "messages"];
    queryClient.setQueryData(key, {
      pages: [
        [
          {
            id: "msg-1",
            channel_id: "channel-1",
            user_id: "user-1",
            content: "hi",
            created_at: "t",
          },
        ],
      ],
      pageParams: [undefined],
    });

    const gateway = new Gateway(queryClient, "ws://localhost/gateway", vi.fn());
    gateway.connect("token-1");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({
      op: "MESSAGE_CREATE",
      d: {
        message: {
          id: "msg-2",
          channel_id: "channel-1",
          user_id: "user-1",
          content: "hello",
          created_at: "t2",
        },
      },
    });

    const data = queryClient.getQueryData<{ pages: unknown[][] }>(key);
    expect(data?.pages[0]).toEqual([
      {
        id: "msg-2",
        channel_id: "channel-1",
        user_id: "user-1",
        content: "hello",
        created_at: "t2",
      },
      {
        id: "msg-1",
        channel_id: "channel-1",
        user_id: "user-1",
        content: "hi",
        created_at: "t",
      },
    ]);
  });

  it("replaces a matching optimistic placeholder instead of duplicating it", () => {
    // Covers the race where the gateway's own broadcast of a just-sent
    // message arrives before useSendMessage's onSuccess has reconciled the
    // optimistic placeholder — without this, both would render at once.
    const queryClient = new QueryClient();
    const key = ["channels", "channel-1", "messages"];
    const optimistic = {
      id: "optimistic-abc",
      channel_id: "channel-1",
      user_id: "user-1",
      content: "hello",
      created_at: "t-optimistic",
    };
    queryClient.setQueryData(key, {
      pages: [[optimistic]],
      pageParams: [undefined],
    });

    const gateway = new Gateway(queryClient, "ws://localhost/gateway", vi.fn());
    gateway.connect("token-1");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({
      op: "MESSAGE_CREATE",
      d: {
        message: {
          id: "msg-real",
          channel_id: "channel-1",
          user_id: "user-1",
          content: "hello",
          created_at: "t-real",
        },
      },
    });

    const data = queryClient.getQueryData<{ pages: unknown[][] }>(key);
    expect(data?.pages[0]).toEqual([
      {
        id: "msg-real",
        channel_id: "channel-1",
        user_id: "user-1",
        content: "hello",
        created_at: "t-real",
      },
    ]);
  });

  it("does not duplicate a message that is already present in the cache", () => {
    const queryClient = new QueryClient();
    const key = ["channels", "channel-1", "messages"];
    const existing = {
      id: "msg-1",
      channel_id: "channel-1",
      user_id: "user-1",
      content: "hi",
      created_at: "t",
    };
    queryClient.setQueryData(key, {
      pages: [[existing]],
      pageParams: [undefined],
    });

    const gateway = new Gateway(queryClient, "ws://localhost/gateway", vi.fn());
    gateway.connect("token-1");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({
      op: "MESSAGE_CREATE",
      d: { message: existing },
    });

    const data = queryClient.getQueryData<{ pages: unknown[][] }>(key);
    expect(data?.pages[0]).toHaveLength(1);
  });

  it("ignores MESSAGE_CREATE for a channel with no cached query", () => {
    const queryClient = new QueryClient();
    const gateway = new Gateway(queryClient, "ws://localhost/gateway", vi.fn());
    gateway.connect("token-1");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({
      op: "MESSAGE_CREATE",
      d: {
        message: {
          id: "msg-1",
          channel_id: "uncached-channel",
          user_id: "user-1",
          content: "hi",
          created_at: "t",
        },
      },
    });

    expect(
      queryClient.getQueryData(["channels", "uncached-channel", "messages"]),
    ).toBeUndefined();
  });

  it("writes PRESENCE_UPDATE into the presence cache entry", () => {
    const queryClient = new QueryClient();
    const gateway = new Gateway(queryClient, "ws://localhost/gateway", vi.fn());
    gateway.connect("token-1");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({
      op: "PRESENCE_UPDATE",
      d: { channel_id: "channel-1", user_ids: ["user-1", "user-2"] },
    });

    expect(
      queryClient.getQueryData(["channels", "channel-1", "presence"]),
    ).toEqual(["user-1", "user-2"]);
  });

  it("writes VOICE_STATE_UPDATE into the voice presence cache entry", () => {
    const queryClient = new QueryClient();
    const gateway = new Gateway(queryClient, "ws://localhost/gateway", vi.fn());
    gateway.connect("token-1");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({
      op: "VOICE_STATE_UPDATE",
      d: { channel_id: "channel-1", user_ids: ["user-1"] },
    });

    expect(
      queryClient.getQueryData(["channels", "channel-1", "voicePresence"]),
    ).toEqual(["user-1"]);
  });

  it("upserts a FRIEND_REQUEST_CREATE event into the pending requests cache", () => {
    const queryClient = new QueryClient();
    const key = ["friends", "requests"];
    const existing = {
      user: { id: "user-2", username: "bob", email: "bob@example.com" },
      status: "pending",
      requested_by_me: false,
      created_at: "t",
      updated_at: "t",
    };
    queryClient.setQueryData(key, [existing]);

    const gateway = new Gateway(queryClient, "ws://localhost/gateway", vi.fn());
    gateway.connect("token-1");
    lastSocket().triggerOpen();
    const incoming = {
      user: { id: "user-3", username: "carol", email: "carol@example.com" },
      status: "pending",
      requested_by_me: false,
      created_at: "t2",
      updated_at: "t2",
    };
    lastSocket().triggerMessage({
      op: "FRIEND_REQUEST_CREATE",
      d: { request: incoming },
    });

    expect(queryClient.getQueryData(key)).toEqual([incoming, existing]);
  });

  it("ignores FRIEND_REQUEST_CREATE when there is no cached pending-requests query", () => {
    const queryClient = new QueryClient();
    const gateway = new Gateway(queryClient, "ws://localhost/gateway", vi.fn());
    gateway.connect("token-1");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({
      op: "FRIEND_REQUEST_CREATE",
      d: {
        request: {
          user: { id: "user-2", username: "bob", email: "bob@example.com" },
          status: "pending",
          requested_by_me: false,
          created_at: "t",
          updated_at: "t",
        },
      },
    });

    expect(queryClient.getQueryData(["friends", "requests"])).toBeUndefined();
  });

  it("moves a FRIEND_REQUEST_ACCEPT event from pending requests into friends", () => {
    const queryClient = new QueryClient();
    const requestsKey = ["friends", "requests"];
    const friendsKey = ["friends"];
    const pending = {
      user: { id: "user-2", username: "bob", email: "bob@example.com" },
      status: "pending",
      requested_by_me: true,
      created_at: "t",
      updated_at: "t",
    };
    queryClient.setQueryData(requestsKey, [pending]);
    queryClient.setQueryData(friendsKey, []);

    const gateway = new Gateway(queryClient, "ws://localhost/gateway", vi.fn());
    gateway.connect("token-1");
    lastSocket().triggerOpen();
    const accepted = { ...pending, status: "accepted" };
    lastSocket().triggerMessage({
      op: "FRIEND_REQUEST_ACCEPT",
      d: { friend: accepted },
    });

    expect(queryClient.getQueryData(requestsKey)).toEqual([]);
    expect(queryClient.getQueryData(friendsKey)).toEqual([accepted]);
  });

  it("removes a FRIEND_REQUEST_DECLINE event's user from pending requests", () => {
    const queryClient = new QueryClient();
    const key = ["friends", "requests"];
    const declined = {
      user: { id: "user-2", username: "bob", email: "bob@example.com" },
      status: "pending",
      requested_by_me: true,
      created_at: "t",
      updated_at: "t",
    };
    queryClient.setQueryData(key, [declined]);

    const gateway = new Gateway(queryClient, "ws://localhost/gateway", vi.fn());
    gateway.connect("token-1");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({
      op: "FRIEND_REQUEST_DECLINE",
      d: { user_id: "user-2" },
    });

    expect(queryClient.getQueryData(key)).toEqual([]);
  });

  it("treats an ERROR received before READY as an auth failure", () => {
    const onAuthError = vi.fn();
    const gateway = new Gateway(
      new QueryClient(),
      "ws://localhost/gateway",
      onAuthError,
    );
    gateway.connect("bad-token");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({
      op: "ERROR",
      d: { message: "invalid or expired token" },
    });

    expect(onAuthError).toHaveBeenCalledOnce();
  });

  it("reconnects with backoff after an unexpected close, and resubscribes on the new connection", () => {
    const gateway = new Gateway(
      new QueryClient(),
      "ws://localhost/gateway",
      vi.fn(),
    );
    gateway.connect("token-1");
    gateway.subscribeToChannel("channel-1");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({ op: "READY", d: { user_id: "user-1" } });

    const firstSocket = lastSocket();
    firstSocket.onclose?.();

    expect(gateway.getStatus()).toBe("reconnecting");
    expect(FakeWebSocket.instances).toHaveLength(1);

    vi.advanceTimersByTime(1000);

    expect(FakeWebSocket.instances).toHaveLength(2);
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({ op: "READY", d: { user_id: "user-1" } });

    expect(sentOps(lastSocket())).toContainEqual({
      op: "SUBSCRIBE",
      d: { channel_id: "channel-1" },
    });
  });

  it("does not reconnect after an intentional disconnect", () => {
    const gateway = new Gateway(
      new QueryClient(),
      "ws://localhost/gateway",
      vi.fn(),
    );
    gateway.connect("token-1");
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({ op: "READY", d: { user_id: "user-1" } });

    gateway.disconnect();

    expect(gateway.getStatus()).toBe("closed");
    vi.advanceTimersByTime(10_000);
    expect(FakeWebSocket.instances).toHaveLength(1);
  });
});
