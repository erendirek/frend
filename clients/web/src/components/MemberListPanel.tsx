import { useGuildMembers } from "../lib/useGuildMembers";

interface MemberListPanelProps {
  guildId: string;
}

export default function MemberListPanel({ guildId }: MemberListPanelProps) {
  const { data: members, isPending, isError } = useGuildMembers(guildId);

  return (
    <aside className="flex w-56 shrink-0 flex-col gap-1 overflow-y-auto border-l border-neutral-800 bg-neutral-950 p-3">
      <h2 className="px-2 py-1 text-xs font-semibold tracking-wide text-neutral-400 uppercase">
        Members
      </h2>
      {isPending && <p className="px-2 text-sm text-neutral-500">Loading…</p>}
      {isError && <p className="px-2 text-sm text-red-400">Failed to load members.</p>}
      <ul>
        {members?.map((member) => (
          <li
            key={member.user_id}
            className="flex items-center justify-between gap-2 truncate rounded px-2 py-1 text-sm text-neutral-300"
          >
            <span className="truncate">{member.username}</span>
            {member.role === "owner" && (
              <span className="text-xs text-neutral-500">Owner</span>
            )}
          </li>
        ))}
      </ul>
    </aside>
  );
}
