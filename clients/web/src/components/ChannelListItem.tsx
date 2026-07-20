import { Link } from "react-router-dom";

interface ChannelListItemProps {
  guildId: string;
  id: string;
  name: string;
  isSelected: boolean;
}

export default function ChannelListItem({ guildId, id, name, isSelected }: ChannelListItemProps) {
  return (
    <li>
      <Link
        to={`/app/${guildId}/${id}`}
        aria-current={isSelected ? "true" : undefined}
        className={`block truncate rounded px-2 py-1 text-sm ${
          isSelected ? "bg-neutral-800 text-neutral-100" : "text-neutral-300 hover:bg-neutral-800"
        }`}
      >
        # {name}
      </Link>
    </li>
  );
}
