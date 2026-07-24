import { Menu } from "lucide-react";
import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";

import AddFriendModal from "../components/AddFriendModal";
import Avatar from "../components/Avatar";
import ChannelArea from "../components/ChannelArea";
import ChannelSettingsModal from "../components/ChannelSettingsModal";
import ConnectionStatus from "../components/ConnectionStatus";
import CreateChannelModal from "../components/CreateChannelModal";
import CreateGuildModal from "../components/CreateGuildModal";
import FriendsPanel from "../components/FriendsPanel";
import GuildSettingsModal from "../components/GuildSettingsModal";
import JoinGuildModal from "../components/JoinGuildModal";
import MemberListPanel from "../components/MemberListPanel";
import Sidebar from "../components/Sidebar";
import Toaster from "../components/Toaster";
import UserSearchModal from "../components/UserSearchModal";
import { useGatewayConnection } from "../lib/useGatewayConnection";
import { useMe } from "../lib/useMe";
import { useVoiceConnection } from "../lib/useVoiceConnection";
import { useChatUiStore } from "../store/chatUiStore";

// The main authenticated chat shell. The URL is the source of truth for
// guild/channel selection — this component mirrors route params into
// chatUiStore, which is what drives the Query hooks and gateway subscription
// (see useGatewayConnection).
export default function ChatLayout() {
  const { guildId, channelId } = useParams();
  const selectGuild = useChatUiStore((state) => state.selectGuild);
  const selectChannel = useChatUiStore((state) => state.selectChannel);
  const toggleSidebarOverlay = useChatUiStore(
    (state) => state.toggleSidebarOverlay,
  );
  const { status } = useGatewayConnection();
  const { join, leave, toggleMute } = useVoiceConnection();
  const { data: me } = useMe();

  useEffect(() => {
    selectGuild(guildId ?? null);
  }, [guildId, selectGuild]);

  useEffect(() => {
    selectChannel(channelId ?? null);
  }, [channelId, selectChannel]);

  return (
    <div className="flex h-screen flex-col bg-surface-app text-text-primary">
      <header className="flex items-center justify-between border-b border-border-subtle px-4 py-2 text-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleSidebarOverlay}
            aria-label="Toggle sidebar"
            className="text-text-muted hover:text-text-primary md:hidden"
          >
            <Menu aria-hidden size={20} />
          </button>
          <ConnectionStatus status={status} />
        </div>
        <Link
          to="/me"
          className="flex items-center gap-2 text-text-muted hover:text-text-primary"
        >
          {me && <Avatar seed={me.username} size={20} />}
          My profile
        </Link>
      </header>
      <div className="relative flex flex-1 overflow-hidden">
        <Sidebar />
        {guildId === "friends" ? (
          <FriendsPanel />
        ) : (
          <ChannelArea
            guildId={guildId ?? null}
            channelId={channelId ?? null}
            join={join}
            leave={leave}
            toggleMute={toggleMute}
          />
        )}
        {guildId && guildId !== "dm" && guildId !== "friends" && (
          <MemberListPanel guildId={guildId} channelId={channelId ?? null} />
        )}
      </div>
      <CreateGuildModal />
      <CreateChannelModal />
      <JoinGuildModal />
      <GuildSettingsModal />
      <ChannelSettingsModal />
      <UserSearchModal />
      <AddFriendModal />
      <Toaster />
    </div>
  );
}
