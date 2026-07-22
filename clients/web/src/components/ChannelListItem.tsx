import { Link } from "react-router-dom";

import { useChatUiStore } from "../store/chatUiStore";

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
          isSelected ? "bg-neutral-800 text-neutral-100" : "text-neutral-300 hover:bg-neutral-800"
        }`}
      >
        # {name}
      </Link>
      {isSelected && isOwner && (
        <button
          type="button"
          onClick={() => openModal("channelSettings")}
          aria-label="Channel settings"
          className="rounded px-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
        >
          ⚙
        </button>
      )}
    </li>
  );
}
