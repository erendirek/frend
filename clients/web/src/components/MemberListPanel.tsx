import { useGuildMembers } from "../lib/useGuildMembers";
import Avatar from "./Avatar";

interface MemberListPanelProps {
  guildId: string;
}

export default function MemberListPanel({ guildId }: MemberListPanelProps) {
  const { data: members, isPending, isError } = useGuildMembers(guildId);

  return (
    <aside className="flex w-56 shrink-0 flex-col gap-1 overflow-y-auto border-l border-border-subtle bg-surface-sunken p-3">
      <h2 className="px-2 py-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
        Members
      </h2>
      {isPending && <p className="px-2 text-sm text-text-faint">Loading…</p>}
      {isError && <p className="px-2 text-sm text-danger-text">Failed to load members.</p>}
      <ul>
        {members?.map((member) => (
          <li
            key={member.user_id}
            className="flex items-center justify-between gap-2 truncate rounded px-2 py-1 text-sm text-text-muted"
          >
            <span className="flex min-w-0 items-center gap-2 truncate">
              <Avatar seed={member.username} size={20} className="shrink-0" />
              <span className="truncate">{member.username}</span>
            </span>
            {member.role === "owner" && (
              <span className="text-xs text-text-faint">Owner</span>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
}
