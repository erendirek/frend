import { Link } from "react-router-dom";

import { useChatUiStore } from "../store/chatUiStore";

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
        className={`block flex-1 truncate rounded px-2 py-1 text-sm ${
          isSelected ? "bg-neutral-800 text-neutral-100" : "text-neutral-300 hover:bg-neutral-800"
        }`}
      >
        {name}
      </Link>
      {isSelected && (
        <button
          type="button"
          onClick={() => openModal("guildSettings")}
          aria-label="Guild settings"
          className="rounded px-1 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
        >
          ⚙
        </button>
      )}
    </li>
  );
}
