import { useChannels } from "../lib/useChannels";
import { useGuilds } from "../lib/useGuilds";
import { useMe } from "../lib/useMe";
import { useChatUiStore } from "../store/chatUiStore";
import ChannelListItem from "./ChannelListItem";

export default function ChannelList() {
  const selectedGuildId = useChatUiStore((state) => state.selectedGuildId);
  const selectedChannelId = useChatUiStore((state) => state.selectedChannelId);
  const openModal = useChatUiStore((state) => state.openModal);
  const { data: channels, isPending, isError } = useChannels(selectedGuildId);
  const { data: me } = useMe();
  const { data: guilds } = useGuilds();
  const guild = guilds?.find((candidate) => candidate.id === selectedGuildId);
  const isOwner = guild !== undefined && me !== undefined && guild.owner_id === me.id;

  if (!selectedGuildId) {
    return <p className="px-2 text-sm text-neutral-500">Select a guild to see its channels.</p>;
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between px-2 py-1">
        <h2 className="text-xs font-semibold tracking-wide text-neutral-400 uppercase">Channels</h2>
        <button
          type="button"
          onClick={() => openModal("createChannel")}
          aria-label="Create channel"
          className="rounded px-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
        >
          +
        </button>
      </div>
      {isPending && <p className="px-2 text-sm text-neutral-500">Loading…</p>}
      {isError && <p className="px-2 text-sm text-red-400">Failed to load channels.</p>}
      <ul>
        {channels?.map((channel) => (
          <ChannelListItem
            key={channel.id}
            guildId={selectedGuildId}
            id={channel.id}
            name={channel.name}
            isSelected={channel.id === selectedChannelId}
            isOwner={isOwner}
          />
        ))}
      </ul>
    </div>
  );
}
