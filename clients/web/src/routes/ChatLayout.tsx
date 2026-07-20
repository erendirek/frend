import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";

import { useGatewayConnection } from "../lib/useGatewayConnection";
import { useChatUiStore } from "../store/chatUiStore";

// The main authenticated chat shell. The URL is the source of truth for
// guild/channel selection — this component mirrors route params into
// chatUiStore, which is what drives the Query hooks and gateway subscription
// (see useGatewayConnection). Sidebar/message-area content is filled in as
// those components land; for now this renders a minimal placeholder.
export default function ChatLayout() {
  const { guildId, channelId } = useParams();
  const selectGuild = useChatUiStore((state) => state.selectGuild);
  const selectChannel = useChatUiStore((state) => state.selectChannel);
  const { status } = useGatewayConnection();

  useEffect(() => {
    selectGuild(guildId ?? null);
  }, [guildId, selectGuild]);

  useEffect(() => {
    selectChannel(channelId ?? null);
  }, [channelId, selectChannel]);

  return (
    <div className="flex h-screen bg-neutral-900 text-neutral-100">
      <aside className="w-64 shrink-0 border-r border-neutral-800 p-4">
        <p className="text-sm text-neutral-400">Gateway: {status}</p>
        <Link to="/me" className="text-sm underline">
          My profile
        </Link>
      </aside>
      <main className="flex flex-1 items-center justify-center text-neutral-500">
        {channelId ? `Channel ${channelId}` : "Select a channel"}
      </main>
    </div>
  );
}
