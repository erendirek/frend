import { ArrowRight, Plus } from "lucide-react";

import { useGuilds } from "../lib/useGuilds";
import { useChatUiStore } from "../store/chatUiStore";
import GuildListItem from "./GuildListItem";

const railButtonClassName =
  "flex h-12 w-12 items-center justify-center rounded-full text-text-muted hover:bg-surface-raised hover:text-text-primary";

export default function GuildList() {
  const { data: guilds, isPending, isError } = useGuilds();
  const selectedGuildId = useChatUiStore((state) => state.selectedGuildId);
  const openModal = useChatUiStore((state) => state.openModal);

  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <h2 className="sr-only">Guilds</h2>
      {isPending && <p className="px-1 text-center text-[11px] text-text-faint">Loading…</p>}
      {isError && (
        <p className="px-1 text-center text-[11px] text-danger-text">Failed to load guilds.</p>
      )}
      <ul className="flex flex-col items-center gap-2">
        {guilds?.map((guild) => (
          <GuildListItem
            key={guild.id}
            id={guild.id}
            name={guild.name}
            isSelected={guild.id === selectedGuildId}
          />
        ))}
      </ul>
      <div className="flex flex-col items-center gap-1 border-t border-border-subtle pt-2">
        <button
          type="button"
          onClick={() => openModal("createGuild")}
          aria-label="Create guild"
          className={railButtonClassName}
        >
          <Plus aria-hidden size={20} />
        </button>
        <button
          type="button"
          onClick={() => openModal("joinGuild")}
          aria-label="Join a server"
          className={railButtonClassName}
        >
          <ArrowRight aria-hidden size={20} />
        </button>
      </div>
    </div>
  );
}
