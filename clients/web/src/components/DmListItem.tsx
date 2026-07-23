import { Link } from "react-router-dom";

import Avatar from "./Avatar";

interface DmListItemProps {
  id: string;
  username: string;
  isSelected: boolean;
}

export default function DmListItem({
  id,
  username,
  isSelected,
}: DmListItemProps) {
  return (
    <li>
      <Link
        to={`/app/dm/${id}`}
        aria-current={isSelected ? "true" : undefined}
        className={`flex items-center gap-2 truncate rounded px-2 py-1 text-sm ${
          isSelected
            ? "bg-surface-raised text-text-selected"
            : "text-text-muted hover:bg-surface-raised"
        }`}
      >
        <Avatar seed={username} size={20} />
        <span className="truncate">{username}</span>
      </Link>
    </li>
  );
}
