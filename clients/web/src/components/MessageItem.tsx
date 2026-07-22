import { useMe } from "../lib/useMe";
import type { Message } from "../lib/useMessages";
import Avatar from "./Avatar";

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

interface MessageItemProps {
  message: Message;
}

export default function MessageItem({ message }: MessageItemProps) {
  const { data: me } = useMe();
  const isOwn = message.user_id === me?.id;
  const isPending = message.id.startsWith("optimistic-");
  const author = isOwn ? "You" : message.username;

  return (
    <div className={`flex gap-3 px-4 py-1 ${isPending ? "opacity-60" : ""}`}>
      <Avatar seed={message.username} size={36} className="mt-0.5 shrink-0" />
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
