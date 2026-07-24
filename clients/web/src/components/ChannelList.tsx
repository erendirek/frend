import { Plus, Settings } from "lucide-react";

import { useChannels } from "../lib/useChannels";
import { useGuilds } from "../lib/useGuilds";
import { useMe } from "../lib/useMe";
import { useChatUiStore } from "../store/chatUiStore";
import ChannelListItem from "./ChannelListItem";
import IconButton from "./IconButton";

export default function ChannelList() {
  const selectedGuildId = useChatUiStore((state) => state.selectedGuildId);
  const selectedChannelId = useChatUiStore((state) => state.selectedChannelId);
  const openModal = useChatUiStore((state) => state.openModal);
  const { data: channels, isPending, isError } = useChannels(selectedGuildId);
  const { data: me } = useMe();
  const { data: guilds } = useGuilds();
  const guild = guilds?.find((candidate) => candidate.id === selectedGuildId);
  const isOwner =
    guild !== undefined && me !== undefined && guild.owner_id === me.id;

  if (!selectedGuildId) {
    return (
      <p className="px-2 py-2 text-sm text-text-faint">
        Select a guild to see its channels.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      {guild && (
        <div className="flex items-center justify-between border-b border-border-subtle px-2 py-2">
          <span className="truncate text-sm font-semibold text-text-primary">
            {guild.name}
          </span>
          <IconButton
            onClick={() => openModal("guildSettings")}
            aria-label="Guild settings"
          >
            <Settings aria-hidden size={16} />
          </IconButton>
        </div>
      )}
      <div className="flex items-center justify-between px-2 py-1">
        <h2 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          Channels
        </h2>
        <IconButton
          onClick={() => openModal("createChannel")}
          aria-label="Create channel"
        >
          <Plus aria-hidden size={16} />
        </IconButton>
      </div>
      {isPending && <p className="px-2 text-sm text-text-faint">Loading…</p>}
      {isError && (
        <p className="px-2 text-sm text-danger-text">
          Failed to load channels.
        </p>
      )}
      <ul>
        {channels?.map((channel) => (
          <ChannelListItem
            key={channel.id}
            guildId={selectedGuildId}
            id={channel.id}
            name={channel.name ?? ""}
            kind={channel.kind}
            isSelected={channel.id === selectedChannelId}
            isOwner={isOwner}
          />
        ))}
      </ul>
    </div>
  );
}
