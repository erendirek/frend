import { useMe } from "../lib/useMe";
import type { Message } from "../lib/useMessages";
import Avatar from "./Avatar";

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

interface MessageItemProps {
  message: Message;
  isGroupStart: boolean;
}

export default function MessageItem({ message, isGroupStart }: MessageItemProps) {
  const { data: me } = useMe();
  const isOwn = message.user_id === me?.id;
  const isPending = message.id.startsWith("optimistic-");
  const author = isOwn ? "You" : message.username;

  if (!isGroupStart) {
    return (
      <div className={`group flex items-start gap-3 px-4 py-0.5 ${isPending ? "opacity-60" : ""}`}>
        <span className="flex w-9 shrink-0 items-center justify-center text-[10px] text-text-faint opacity-0 group-hover:opacity-100">
          {formatTime(message.created_at)}
        </span>
        <p className="min-w-0 flex-1 text-sm break-words text-text-primary">{message.content}</p>
      </div>
    );
  }

  return (
    <div className={`flex items-start gap-3 px-4 py-1.5 ${isPending ? "opacity-60" : ""}`}>
      <Avatar seed={message.username} size={36} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-semibold text-text-primary">{author}</span>
          <span className="text-xs text-text-faint">{formatTime(message.created_at)}</span>
          {isPending && <span className="text-xs text-text-faint">Sending…</span>}
        </div>
        <p className="text-sm break-words text-text-primary">{message.content}</p>
      </div>
    </div>
  );
}
