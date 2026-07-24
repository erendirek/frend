import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import type { components } from "@frend/api-client";

type Message = components["schemas"]["MessageResponse"];
type Friendship = components["schemas"]["FriendshipResponse"];

type ClientOp =
  | { op: "IDENTIFY"; d: { token: string } }
  | { op: "SUBSCRIBE"; d: { channel_id: string } }
  | { op: "UNSUBSCRIBE"; d: { channel_id: string } };

type ServerEvent =
  | { op: "READY"; d: { user_id: string } }
  | { op: "MESSAGE_CREATE"; d: { message: Message } }
  | { op: "PRESENCE_UPDATE"; d: { channel_id: string; user_ids: string[] } }
  | { op: "VOICE_STATE_UPDATE"; d: { channel_id: string; user_ids: string[] } }
  | { op: "FRIEND_REQUEST_CREATE"; d: { request: Friendship } }
  | { op: "FRIEND_REQUEST_ACCEPT"; d: { friend: Friendship } }
  | { op: "FRIEND_REQUEST_DECLINE"; d: { user_id: string } }
  | { op: "ERROR"; d: { message: string } };

export type GatewayStatus =
  "idle" | "connecting" | "open" | "reconnecting" | "closed";

const BASE_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 8000;

// Owns the live WS connection to `/gateway` (see services/api/src/gateway/mod.rs
// for the authoritative protocol). Not a React hook itself so the connection
// survives component remounts; useGatewayConnection wraps it for lifecycle.
export class Gateway {
  private ws: WebSocket | null = null;
  private status: GatewayStatus = "idle";
  private token: string | null = null;
  private subscribedChannelId: string | null = null;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private closedIntentionally = false;
  private readonly listeners = new Set<(status: GatewayStatus) => void>();

  constructor(
    private readonly queryClient: QueryClient,
    private readonly url: string,
    private readonly onAuthError: () => void,
  ) {}

  onStatusChange(listener: (status: GatewayStatus) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getStatus(): GatewayStatus {
    return this.status;
  }

  connect(token: string) {
    this.token = token;
    this.closedIntentionally = false;
    this.open();
  }

  // No-op if already subscribed to this channel; otherwise unsubscribes the
  // previous channel (if the socket is open) and subscribes to the new one.
  // The channel id is remembered regardless of connection state so a
  // subsequent reconnect can resubscribe once READY arrives.
  subscribeToChannel(channelId: string | null) {
    if (this.subscribedChannelId === channelId) {
      return;
    }
    if (this.subscribedChannelId && this.status === "open") {
      this.send({
        op: "UNSUBSCRIBE",
        d: { channel_id: this.subscribedChannelId },
      });
    }
    this.subscribedChannelId = channelId;
    if (channelId && this.status === "open") {
      this.send({ op: "SUBSCRIBE", d: { channel_id: channelId } });
    }
  }

  disconnect() {
    this.closedIntentionally = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close(1000);
    this.ws = null;
    this.setStatus("closed");
  }

  private open() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.setStatus(this.reconnectAttempt > 0 ? "reconnecting" : "connecting");

    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.send({ op: "IDENTIFY", d: { token: this.token! } });
    };
    ws.onmessage = (event: MessageEvent) => this.handleMessage(event);
    ws.onclose = () => this.handleClose();
  }

  private handleMessage(event: MessageEvent) {
    const serverEvent = JSON.parse(event.data as string) as ServerEvent;
    switch (serverEvent.op) {
      case "READY":
        this.reconnectAttempt = 0;
        this.setStatus("open");
        if (this.subscribedChannelId) {
          this.send({
            op: "SUBSCRIBE",
            d: { channel_id: this.subscribedChannelId },
          });
        }
        break;
      case "MESSAGE_CREATE":
        this.applyMessageCreate(serverEvent.d.message);
        break;
      case "PRESENCE_UPDATE":
        this.queryClient.setQueryData(
          ["channels", serverEvent.d.channel_id, "presence"],
          serverEvent.d.user_ids,
        );
        break;
      case "VOICE_STATE_UPDATE":
        this.queryClient.setQueryData(
          ["channels", serverEvent.d.channel_id, "voicePresence"],
          serverEvent.d.user_ids,
        );
        break;
      case "FRIEND_REQUEST_CREATE":
        this.applyFriendRequestCreate(serverEvent.d.request);
        break;
      case "FRIEND_REQUEST_ACCEPT":
        this.applyFriendRequestAccept(serverEvent.d.friend);
        break;
      case "FRIEND_REQUEST_DECLINE":
        this.applyFriendRequestDecline(serverEvent.d.user_id);
        break;
      case "ERROR":
        // Only reachable before READY is our own IDENTIFY being rejected —
        // subscribe/unsubscribe errors arrive after status is already "open".
        // There's no in-band reauth over the gateway, so treat this as fatal.
        if (this.status !== "open") {
          this.closedIntentionally = true;
          this.onAuthError();
          this.ws?.close();
        }
        break;
    }
  }

  // A message this client just sent can arrive here before useSendMessage's
  // own onSuccess has reconciled its optimistic placeholder (see
  // lib/useSendMessage.ts) — prepending unconditionally would render both at
  // once for the brief window until onSuccess catches up. Replacing a
  // matching placeholder in place closes that race instead of just narrowing it.
  private applyMessageCreate(message: Message) {
    this.queryClient.setQueryData<InfiniteData<Message[]>>(
      ["channels", message.channel_id, "messages"],
      (old) => {
        if (!old) {
          return old;
        }
        const alreadyPresent = old.pages.some((page) =>
          page.some((m) => m.id === message.id),
        );
        if (alreadyPresent) {
          return old;
        }
        const isMatchingOptimisticPlaceholder = (m: Message) =>
          m.id.startsWith("optimistic-") &&
          m.user_id === message.user_id &&
          m.content === message.content;
        const hasMatchingOptimistic = old.pages.some((page) =>
          page.some(isMatchingOptimisticPlaceholder),
        );
        if (hasMatchingOptimistic) {
          return {
            ...old,
            pages: old.pages.map((page) =>
              page.map((m) =>
                isMatchingOptimisticPlaceholder(m) ? message : m,
              ),
            ),
          };
        }
        const [firstPage, ...restPages] = old.pages;
        return { ...old, pages: [[message, ...firstPage], ...restPages] };
      },
    );
  }

  // A new or newly-mutual friend request — upsert by the other user's id so
  // a re-delivered event (e.g. reconnect) doesn't duplicate the entry.
  private applyFriendRequestCreate(request: Friendship) {
    this.queryClient.setQueryData<Friendship[]>(
      ["friends", "requests"],
      (old) => {
        if (!old) {
          return old;
        }
        const withoutExisting = old.filter(
          (r) => r.user.id !== request.user.id,
        );
        return [request, ...withoutExisting];
      },
    );
  }

  // Accept moves the entry from pending requests into the friends list —
  // either side (the acceptor or the original requester) can receive this.
  private applyFriendRequestAccept(friend: Friendship) {
    this.queryClient.setQueryData<Friendship[]>(
      ["friends", "requests"],
      (old) => (old ? old.filter((r) => r.user.id !== friend.user.id) : old),
    );
    this.queryClient.setQueryData<Friendship[]>(["friends"], (old) => {
      if (!old) {
        return old;
      }
      const withoutExisting = old.filter((f) => f.user.id !== friend.user.id);
      return [friend, ...withoutExisting];
    });
  }

  private applyFriendRequestDecline(userId: string) {
    this.queryClient.setQueryData<Friendship[]>(
      ["friends", "requests"],
      (old) => (old ? old.filter((r) => r.user.id !== userId) : old),
    );
  }

  private handleClose() {
    if (this.closedIntentionally) {
      this.setStatus("closed");
      return;
    }
    this.setStatus("reconnecting");
    const delay = Math.min(
      BASE_BACKOFF_MS * 2 ** this.reconnectAttempt,
      MAX_BACKOFF_MS,
    );
    const jitter = delay * 0.2 * Math.random();
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => this.open(), delay + jitter);
  }

  private send(op: ClientOp) {
    this.ws?.send(JSON.stringify(op));
  }

  private setStatus(status: GatewayStatus) {
    this.status = status;
    for (const listener of this.listeners) {
      listener(status);
    }
  }
}
