import { useState } from "react";
import type { FormEvent } from "react";

import { useJoinGuild } from "../lib/useJoinGuild";
import { useChatUiStore } from "../store/chatUiStore";

export default function JoinGuildModal() {
  const isOpen = useChatUiStore((state) => state.isJoinGuildModalOpen);
  const closeModal = useChatUiStore((state) => state.closeModal);
  const [guildId, setGuildId] = useState("");
  const joinGuild = useJoinGuild();

  if (!isOpen) {
    return null;
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = guildId.trim();
    if (!trimmed) {
      return;
    }
    joinGuild.mutate(trimmed, {
      onSuccess: () => {
        setGuildId("");
        closeModal();
      },
    });
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/50">
      <form onSubmit={handleSubmit} className="flex w-80 flex-col gap-3 rounded bg-neutral-900 p-4">
        <h2 className="text-sm font-semibold text-neutral-100">Join a server</h2>
        <label htmlFor="join-guild-id" className="sr-only">
          Guild ID
        </label>
        <input
          id="join-guild-id"
          value={guildId}
          onChange={(event) => setGuildId(event.target.value)}
          placeholder="Guild ID"
          className="rounded bg-neutral-800 px-3 py-2 text-sm text-neutral-100 outline-none"
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={closeModal} className="px-3 py-1 text-sm text-neutral-400">
            Cancel
          </button>
          <button
            type="submit"
            disabled={joinGuild.isPending || guildId.trim().length === 0}
            className="rounded bg-indigo-600 px-3 py-1 text-sm font-medium text-white disabled:opacity-50"
          >
            Join
          </button>
        </div>
        {joinGuild.isError && (
          <p role="alert" className="text-xs text-red-400">
            Failed to join guild.
          </p>
        )}
      </form>
    </div>
  );
}
