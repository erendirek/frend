import type { Message } from "./useMessages";

const GROUP_WINDOW_MS = 5 * 60 * 1000;

export type MessageRow =
  | { type: "divider"; key: string; label: string }
  | { type: "message"; key: string; message: Message; isGroupStart: boolean };

function isOptimistic(message: Message) {
  return message.id.startsWith("optimistic-");
}

function dayLabel(date: Date, now: Date) {
  if (date.toDateString() === now.toDateString()) {
    return "Today";
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return "Yesterday";
  }
  return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

// Turns a flat, oldest-to-newest message list into a render-ready row list:
// a day-divider row whenever the calendar day changes, and a group-start flag
// per message (consecutive same-author messages within GROUP_WINDOW_MS on the
// same day collapse their header in the UI). Pure and virtualizer-agnostic —
// MessageList just maps this over rows.
export function buildMessageRows(messages: Message[]): MessageRow[] {
  const now = new Date();
  const rows: MessageRow[] = [];
  let previous: Message | null = null;

  for (const message of messages) {
    const createdAt = new Date(message.created_at);
    const dayChanged = !previous || createdAt.toDateString() !== new Date(previous.created_at).toDateString();

    if (dayChanged) {
      rows.push({ type: "divider", key: `divider-${createdAt.toDateString()}`, label: dayLabel(createdAt, now) });
    }

    const isGroupStart =
      dayChanged ||
      isOptimistic(message) ||
      previous === null ||
      previous.user_id !== message.user_id ||
      isOptimistic(previous) ||
      createdAt.getTime() - new Date(previous.created_at).getTime() > GROUP_WINDOW_MS;

    rows.push({ type: "message", key: message.id, message, isGroupStart });
    previous = message;
  }

  return rows;
}
