import { Settings } from "lucide-react";
import { Link } from "react-router-dom";

import { useChatUiStore } from "../store/chatUiStore";
import IconButton from "./IconButton";

interface ChannelListItemProps {
  guildId: string;
  id: string;
  name: string;
  isSelected: boolean;
  isOwner: boolean;
}

export default function ChannelListItem({
  guildId,
  id,
  name,
  isSelected,
  isOwner,
}: ChannelListItemProps) {
  const openModal = useChatUiStore((state) => state.openModal);

  return (
    <li className="flex items-center gap-1">
      <Link
        to={`/app/${guildId}/${id}`}
        aria-current={isSelected ? "true" : undefined}
        className={`block flex-1 truncate rounded px-2 py-1 text-sm ${
          isSelected
            ? "bg-surface-raised text-text-selected"
            : "text-text-muted hover:bg-surface-raised"
        }`}
      >
        # {name}
      </Link>
      {isSelected && isOwner && (
        <IconButton onClick={() => openModal("channelSettings")} aria-label="Channel settings">
          <Settings aria-hidden size={16} />
        </IconButton>
      )}
    </li>
  );
}
