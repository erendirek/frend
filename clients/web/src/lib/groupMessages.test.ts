import { describe, expect, it } from "vitest";

import { buildMessageRows } from "./groupMessages";
import type { Message } from "./useMessages";

function msg(overrides: Partial<Message>): Message {
  return {
    id: "msg-1",
    channel_id: "channel-1",
    user_id: "user-1",
    username: "alice",
    content: "hi",
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("buildMessageRows", () => {
  it("gives the first message a day divider and a group start", () => {
    const rows = buildMessageRows([msg({})]);

    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ type: "divider" });
    expect(rows[1]).toMatchObject({ type: "message", isGroupStart: true });
  });

  it("groups consecutive same-author messages within 5 minutes", () => {
    const rows = buildMessageRows([
      msg({ id: "msg-1", created_at: "2026-01-01T00:00:00Z" }),
      msg({ id: "msg-2", created_at: "2026-01-01T00:04:00Z" }),
    ]);

    const messageRows = rows.filter((r) => r.type === "message");
    expect(messageRows).toHaveLength(2);
    expect(messageRows[0]).toMatchObject({ isGroupStart: true });
    expect(messageRows[1]).toMatchObject({ isGroupStart: false });
  });

  it("breaks the group when the gap exceeds 5 minutes", () => {
    const rows = buildMessageRows([
      msg({ id: "msg-1", created_at: "2026-01-01T00:00:00Z" }),
      msg({ id: "msg-2", created_at: "2026-01-01T00:06:00Z" }),
    ]);

    const messageRows = rows.filter((r) => r.type === "message");
    expect(messageRows[1]).toMatchObject({ isGroupStart: true });
  });

  it("breaks the group when the author changes", () => {
    const rows = buildMessageRows([
      msg({ id: "msg-1", user_id: "user-1", created_at: "2026-01-01T00:00:00Z" }),
      msg({ id: "msg-2", user_id: "user-2", created_at: "2026-01-01T00:00:30Z" }),
    ]);

    const messageRows = rows.filter((r) => r.type === "message");
    expect(messageRows[1]).toMatchObject({ isGroupStart: true });
  });

  it("inserts a divider and breaks the group on a day change", () => {
    // Noon local time on consecutive days — unambiguous in any timezone,
    // unlike a UTC-midnight-adjacent pair which can land on the same local day.
    const dayOne = new Date(2026, 0, 1, 12, 0, 0).toISOString();
    const dayTwo = new Date(2026, 0, 2, 12, 0, 0).toISOString();
    const rows = buildMessageRows([
      msg({ id: "msg-1", created_at: dayOne }),
      msg({ id: "msg-2", created_at: dayTwo }),
    ]);

    const dividers = rows.filter((r) => r.type === "divider");
    expect(dividers).toHaveLength(2);
    const messageRows = rows.filter((r) => r.type === "message");
    expect(messageRows[1]).toMatchObject({ isGroupStart: true });
  });

  it("always treats an optimistic message as its own group start", () => {
    const rows = buildMessageRows([
      msg({ id: "msg-1", created_at: "2026-01-01T00:00:00Z" }),
      msg({ id: "optimistic-abc", created_at: "2026-01-01T00:00:10Z" }),
    ]);

    const messageRows = rows.filter((r) => r.type === "message");
    expect(messageRows[1]).toMatchObject({ isGroupStart: true });
  });

  it("labels today and yesterday relative to now, and uses a full date otherwise", () => {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);

    const rows = buildMessageRows([
      // Noon local time, to stay unambiguous regardless of the runner's timezone.
      msg({ id: "msg-old", created_at: new Date(2020, 2, 15, 12, 0, 0).toISOString() }),
      msg({ id: "msg-yesterday", created_at: yesterday.toISOString() }),
      msg({ id: "msg-today", created_at: now.toISOString() }),
    ]);

    const dividers = rows.filter((r) => r.type === "divider").map((r) => r.label);
    expect(dividers).toEqual(["March 15, 2020", "Yesterday", "Today"]);
  });

  it("returns an empty array for no messages", () => {
    expect(buildMessageRows([])).toEqual([]);
  });
});
