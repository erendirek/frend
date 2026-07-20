import { Link } from "react-router-dom";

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
        className={`block truncate rounded px-2 py-1 text-sm ${
          isSelected ? "bg-neutral-800 text-neutral-100" : "text-neutral-300 hover:bg-neutral-800"
        }`}
      >
        {name}
      </Link>
    </li>
  );
}
