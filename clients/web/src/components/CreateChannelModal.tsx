import { useState } from "react";
import type { FormEvent } from "react";

import { useCreateChannel } from "../lib/useCreateChannel";
import { useChatUiStore } from "../store/chatUiStore";

export default function CreateChannelModal() {
  const isOpen = useChatUiStore((state) => state.isCreateChannelModalOpen);
  const guildId = useChatUiStore((state) => state.selectedGuildId);
  const closeModal = useChatUiStore((state) => state.closeModal);
  const [name, setName] = useState("");
  const createChannel = useCreateChannel(guildId ?? "");

  if (!isOpen || !guildId) {
    return null;
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    createChannel.mutate(trimmed, {
      onSuccess: () => {
        setName("");
        closeModal();
      },
    });
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/50">
      <form onSubmit={handleSubmit} className="flex w-80 flex-col gap-3 rounded bg-neutral-900 p-4">
        <h2 className="text-sm font-semibold text-neutral-100">Create a channel</h2>
        <label htmlFor="create-channel-name" className="sr-only">
          Channel name
        </label>
        <input
          id="create-channel-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Channel name"
          className="rounded bg-neutral-800 px-3 py-2 text-sm text-neutral-100 outline-none"
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={closeModal} className="px-3 py-1 text-sm text-neutral-400">
            Cancel
          </button>
          <button
            type="submit"
            disabled={createChannel.isPending || name.trim().length === 0}
            className="rounded bg-indigo-600 px-3 py-1 text-sm font-medium text-white disabled:opacity-50"
          >
            Create
          </button>
        </div>
        {createChannel.isError && (
          <p role="alert" className="text-xs text-red-400">
            Failed to create channel.
          </p>
        )}
      </form>
    </div>
  );
}
