import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";

import Sidebar from "../components/Sidebar";
import { useGatewayConnection } from "../lib/useGatewayConnection";
import { useChatUiStore } from "../store/chatUiStore";

// The main authenticated chat shell. The URL is the source of truth for
// guild/channel selection — this component mirrors route params into
// chatUiStore, which is what drives the Query hooks and gateway subscription
// (see useGatewayConnection). The message area is a placeholder until
// MessageList/Composer land in a follow-up commit.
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
    <div className="flex h-screen flex-col bg-neutral-900 text-neutral-100">
      <header className="flex items-center justify-between border-b border-neutral-800 px-4 py-2 text-sm">
        <span className="text-neutral-400">Gateway: {status}</span>
        <Link to="/me" className="underline">
          My profile
        </Link>
      </header>
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex flex-1 items-center justify-center text-neutral-500">
          {channelId ? `Channel ${channelId}` : "Select a channel"}
        </main>
      </div>
    </div>
  );
}
