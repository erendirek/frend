import { Plus } from "lucide-react";

import { useDmChannels } from "../lib/useDmChannels";
import { useChatUiStore } from "../store/chatUiStore";
import DmListItem from "./DmListItem";
import IconButton from "./IconButton";

export default function DmList() {
  const selectedChannelId = useChatUiStore((state) => state.selectedChannelId);
  const openModal = useChatUiStore((state) => state.openModal);
  const { data: dms, isPending, isError } = useDmChannels();

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between px-2 py-1">
        <h2 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          Direct Messages
        </h2>
        <IconButton
          onClick={() => openModal("startDm")}
          aria-label="New direct message"
        >
          <Plus aria-hidden size={16} />
        </IconButton>
      </div>
      {isPending && <p className="px-2 text-sm text-text-faint">Loading…</p>}
      {isError && (
        <p className="px-2 text-sm text-danger-text">
          Failed to load conversations.
        </p>
      )}
      <ul>
        {dms?.map((dm) => (
          <DmListItem
            key={dm.id}
            id={dm.id}
            username={dm.other_user.username}
            isSelected={dm.id === selectedChannelId}
          />
        ))}
      </ul>
    </div>
  );
}
