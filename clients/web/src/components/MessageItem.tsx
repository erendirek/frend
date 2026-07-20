import { useMe } from "../lib/useMe";
import type { Message } from "../lib/useMessages";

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
  // The API has no username-lookup endpoint for other members (MessageResponse
  // only carries user_id), so anyone but the current user is labeled by a
  // short id fragment — a member directory with usernames is backlog.
  const author = isOwn ? "You" : `user-${message.user_id.slice(0, 8)}`;

  return (
    <div className={`px-4 py-1 ${isPending ? "opacity-60" : ""}`}>
      <div className="flex items-baseline gap-2">
        <span className="text-sm font-semibold text-neutral-200">{author}</span>
        <span className="text-xs text-neutral-500">{formatTime(message.created_at)}</span>
        {isPending && <span className="text-xs text-neutral-500">Sending…</span>}
      </div>
      <p className="text-sm break-words text-neutral-100">{message.content}</p>
    </div>
  );
}
