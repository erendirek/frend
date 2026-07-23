import { useGuildMembers } from "../lib/useGuildMembers";
import { usePresence } from "../lib/usePresence";
import Avatar from "./Avatar";

interface MemberListPanelProps {
  guildId: string;
  channelId: string | null;
}

export default function MemberListPanel({ guildId, channelId }: MemberListPanelProps) {
  const { data: members, isPending, isError } = useGuildMembers(guildId);
  const { data: presentUserIds } = usePresence(channelId);

  return (
    <aside className="hidden w-56 shrink-0 flex-col gap-1 overflow-y-auto border-l border-border-subtle bg-surface-sunken p-3 md:flex">
      <h2 className="px-2 py-1 text-xs font-semibold tracking-wide text-text-muted uppercase">
        Members
      </h2>
      {isPending && <p className="px-2 text-sm text-text-faint">Loading…</p>}
      {isError && <p className="px-2 text-sm text-danger-text">Failed to load members.</p>}
      <ul className="flex flex-col gap-1.5">
        {members?.map((member) => (
          <li
            key={member.user_id}
            className="flex items-center justify-between gap-2 truncate rounded px-2 py-1.5 text-sm text-text-muted"
          >
            <span className="flex min-w-0 items-center gap-2">
              <span className="relative shrink-0">
                <Avatar seed={member.username} size={20} />
                {presentUserIds?.includes(member.user_id) && (
                  <span
                    data-testid="presence-dot"
                    title="Currently in this channel"
                    className="absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full bg-status-online ring-2 ring-surface-sunken"
                  />
                )}
              </span>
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
