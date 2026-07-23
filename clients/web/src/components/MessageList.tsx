import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useMemo, useRef } from "react";

import { buildMessageRows } from "../lib/groupMessages";
import { useMessages } from "../lib/useMessages";
import DateDivider from "./DateDivider";
import MessageItem from "./MessageItem";

const NEAR_BOTTOM_THRESHOLD_PX = 150;
const LOAD_MORE_THRESHOLD_PX = 100;

interface MessageListProps {
  channelId: string;
}

// Virtualized, bottom-anchored message log. Pages arrive newest-first (see
// lib/useMessages), so we flatten + reverse once to render top-to-bottom
// oldest-to-newest, like a normal chat transcript, and use plain scroll
// position math (rather than CSS flex-col-reverse) to anchor to the bottom
// and to preserve scroll position when older history is prepended.
export default function MessageList({ channelId }: MessageListProps) {
  const { data, isPending, isError, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useMessages(channelId);
  const parentRef = useRef<HTMLDivElement>(null);
  const isLoadingOlderRef = useRef(false);
  const scrollHeightBeforeLoadRef = useRef(0);

  const messages = useMemo(() => {
    const flat = data?.pages.flat() ?? [];
    return [...flat].reverse();
  }, [data]);

  const rows = useMemo(() => buildMessageRows(messages), [messages]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 8,
  });

  const lastMessageId = messages.at(-1)?.id;

  useEffect(() => {
    if (isLoadingOlderRef.current) {
      return;
    }
    const el = parentRef.current;
    if (!el || rows.length === 0) {
      return;
    }
    const isNearBottom =
      el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_THRESHOLD_PX;
    if (isNearBottom) {
      virtualizer.scrollToIndex(rows.length - 1, { align: "end" });
    }
    // Only re-anchor when the newest message changes, not on every re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastMessageId]);

  const handleScroll = () => {
    const el = parentRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) {
      return;
    }
    if (el.scrollTop > LOAD_MORE_THRESHOLD_PX) {
      return;
    }
    isLoadingOlderRef.current = true;
    scrollHeightBeforeLoadRef.current = el.scrollHeight;
    void fetchNextPage().then(() => {
      requestAnimationFrame(() => {
        const anchor = parentRef.current;
        if (anchor) {
          anchor.scrollTop += anchor.scrollHeight - scrollHeightBeforeLoadRef.current;
        }
        isLoadingOlderRef.current = false;
      });
    });
  };

  if (isPending) {
    return <p className="p-4 text-sm text-text-faint">Loading messages…</p>;
  }
  if (isError) {
    return <p className="p-4 text-sm text-danger-text">Failed to load messages.</p>;
  }

  return (
    <div
      ref={parentRef}
      onScroll={handleScroll}
      data-testid="message-list"
      className="flex-1 overflow-y-auto"
    >
      <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
        {virtualizer.getVirtualItems().map((virtualItem) => {
          const row = rows[virtualItem.index];
          return (
            <div
              key={row.key}
              data-index={virtualItem.index}
              ref={virtualizer.measureElement}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translateY(${virtualItem.start}px)`,
              }}
            >
              {row.type === "divider" ? (
                <DateDivider label={row.label} />
              ) : (
                <MessageItem message={row.message} isGroupStart={row.isGroupStart} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
