import { useGuilds } from "../lib/useGuilds";
import { useChatUiStore } from "../store/chatUiStore";
import GuildListItem from "./GuildListItem";

export default function GuildList() {
  const { data: guilds, isPending, isError } = useGuilds();
  const selectedGuildId = useChatUiStore((state) => state.selectedGuildId);
  const openModal = useChatUiStore((state) => state.openModal);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between px-2 py-1">
        <h2 className="text-xs font-semibold tracking-wide text-neutral-400 uppercase">Guilds</h2>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => openModal("joinGuild")}
            aria-label="Join a server"
            className="rounded px-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
          >
            →
          </button>
          <button
            type="button"
            onClick={() => openModal("createGuild")}
            aria-label="Create guild"
            className="rounded px-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
          >
            +
          </button>
        </div>
      </div>
      {isPending && <p className="px-2 text-sm text-neutral-500">Loading…</p>}
      {isError && <p className="px-2 text-sm text-red-400">Failed to load guilds.</p>}
      <ul>
        {guilds?.map((guild) => (
          <GuildListItem
            key={guild.id}
            id={guild.id}
            name={guild.name}
            isSelected={guild.id === selectedGuildId}
          />
        ))}
      </ul>
    </div>
  );
}
