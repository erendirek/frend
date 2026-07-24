import { Settings, Volume2 } from "lucide-react";
import { Link } from "react-router-dom";

import { useChatUiStore } from "../store/chatUiStore";
import IconButton from "./IconButton";

interface ChannelListItemProps {
  guildId: string;
  id: string;
  name: string;
  kind: string;
  isSelected: boolean;
  isOwner: boolean;
}

export default function ChannelListItem({
  guildId,
  id,
  name,
  kind,
  isSelected,
  isOwner,
}: ChannelListItemProps) {
  const openModal = useChatUiStore((state) => state.openModal);

  return (
    <li className="flex items-center gap-1">
      <Link
        to={`/app/${guildId}/${id}`}
        aria-current={isSelected ? "true" : undefined}
        className={`flex flex-1 items-center gap-1.5 truncate rounded px-2 py-1 text-sm ${
          isSelected
            ? "bg-surface-raised text-text-selected"
            : "text-text-muted hover:bg-surface-raised"
        }`}
      >
        {kind === "voice" ? (
          <>
            <Volume2 aria-hidden size={16} className="shrink-0" />
            {name}
          </>
        ) : (
          `# ${name}`
        )}
      </Link>
      {isSelected && isOwner && (
        <IconButton
          onClick={() => openModal("channelSettings")}
          aria-label="Channel settings"
        >
          <Settings aria-hidden size={16} />
        </IconButton>
      )}
    </li>
  );
}
