import { ArrowRight, Plus } from "lucide-react";

import { useGuilds } from "../lib/useGuilds";
import { useChatUiStore } from "../store/chatUiStore";
import GuildListItem from "./GuildListItem";
import IconButton from "./IconButton";

export default function GuildList() {
  const { data: guilds, isPending, isError } = useGuilds();
  const selectedGuildId = useChatUiStore((state) => state.selectedGuildId);
  const openModal = useChatUiStore((state) => state.openModal);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between px-2 py-1">
        <h2 className="text-xs font-semibold tracking-wide text-text-muted uppercase">Guilds</h2>
        <div className="flex gap-1">
          <IconButton onClick={() => openModal("joinGuild")} aria-label="Join a server">
            <ArrowRight aria-hidden size={16} />
          </IconButton>
          <IconButton onClick={() => openModal("createGuild")} aria-label="Create guild">
            <Plus aria-hidden size={16} />
          </IconButton>
        </div>
      </div>
      {isPending && <p className="px-2 text-sm text-text-faint">Loading…</p>}
      {isError && <p className="px-2 text-sm text-danger-text">Failed to load guilds.</p>}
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
