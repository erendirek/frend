import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";

import ChannelSettingsModal from "../components/ChannelSettingsModal";
import ConnectionStatus from "../components/ConnectionStatus";
import CreateChannelModal from "../components/CreateChannelModal";
import CreateGuildModal from "../components/CreateGuildModal";
import GuildSettingsModal from "../components/GuildSettingsModal";
import JoinGuildModal from "../components/JoinGuildModal";
import MemberListPanel from "../components/MemberListPanel";
import MessageArea from "../components/MessageArea";
import Sidebar from "../components/Sidebar";
import Toaster from "../components/Toaster";
import { useGatewayConnection } from "../lib/useGatewayConnection";
import { useChatUiStore } from "../store/chatUiStore";

// The main authenticated chat shell. The URL is the source of truth for
// guild/channel selection — this component mirrors route params into
// chatUiStore, which is what drives the Query hooks and gateway subscription
// (see useGatewayConnection).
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
        <ConnectionStatus status={status} />
        <Link to="/me" className="underline">
          My profile
        </Link>
      </header>
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <MessageArea channelId={channelId ?? null} />
        {guildId && <MemberListPanel guildId={guildId} />}
      </div>
      <CreateGuildModal />
      <CreateChannelModal />
      <JoinGuildModal />
      <GuildSettingsModal />
      <ChannelSettingsModal />
      <Toaster />
    </div>
  );
}
