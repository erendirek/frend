import Composer from "./Composer";
import MessageList from "./MessageList";

interface MessageAreaProps {
  channelId: string | null;
}

export default function MessageArea({ channelId }: MessageAreaProps) {
  if (!channelId) {
    return (
      <main className="flex flex-1 items-center justify-center text-neutral-500">
        Select a channel
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col overflow-hidden">
      <MessageList channelId={channelId} />
      <Composer channelId={channelId} />
    </main>
  );
}
