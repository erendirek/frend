import { Link } from "react-router-dom";

import GuildIcon from "./GuildIcon";

interface GuildListItemProps {
  id: string;
  name: string;
  isSelected: boolean;
}

export default function GuildListItem({ id, name, isSelected }: GuildListItemProps) {
  return (
    <li>
      <Link
        to={`/app/${id}`}
        aria-current={isSelected ? "true" : undefined}
        title={name}
        className={`flex h-14 w-14 items-center justify-center rounded-full ${
          isSelected ? "bg-surface-raised" : "hover:bg-surface-raised"
        }`}
      >
        <span className="sr-only">{name}</span>
        <GuildIcon seed={name} size={48} />
      </Link>
    </li>
  );
}
