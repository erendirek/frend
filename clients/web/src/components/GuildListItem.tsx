import { Settings } from "lucide-react";
import { Link } from "react-router-dom";

import { useChatUiStore } from "../store/chatUiStore";
import GuildIcon from "./GuildIcon";
import IconButton from "./IconButton";

interface GuildListItemProps {
  id: string;
  name: string;
  isSelected: boolean;
}

export default function GuildListItem({ id, name, isSelected }: GuildListItemProps) {
  const openModal = useChatUiStore((state) => state.openModal);

  return (
    <li className="flex items-center gap-1">
      <Link
        to={`/app/${id}`}
        aria-current={isSelected ? "true" : undefined}
        className={`flex min-w-0 flex-1 items-center gap-2 truncate rounded px-2 py-1 text-sm ${
          isSelected
            ? "bg-surface-raised text-text-selected"
            : "text-text-muted hover:bg-surface-raised"
        }`}
      >
        <GuildIcon seed={name} size={20} className="shrink-0" />
        <span className="truncate">{name}</span>
      </Link>
      {isSelected && (
        <IconButton onClick={() => openModal("guildSettings")} aria-label="Guild settings">
          <Settings aria-hidden size={16} />
        </IconButton>
      )}
    </li>
  );
}
