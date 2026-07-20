import { useState } from "react";
import type { FormEvent } from "react";

import { useCreateGuild } from "../lib/useCreateGuild";
import { useChatUiStore } from "../store/chatUiStore";

export default function CreateGuildModal() {
  const isOpen = useChatUiStore((state) => state.isCreateGuildModalOpen);
  const closeModal = useChatUiStore((state) => state.closeModal);
  const [name, setName] = useState("");
  const createGuild = useCreateGuild();

  if (!isOpen) {
    return null;
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    createGuild.mutate(trimmed, {
      onSuccess: () => {
        setName("");
        closeModal();
      },
    });
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/50">
      <form onSubmit={handleSubmit} className="flex w-80 flex-col gap-3 rounded bg-neutral-900 p-4">
        <h2 className="text-sm font-semibold text-neutral-100">Create a guild</h2>
        <label htmlFor="create-guild-name" className="sr-only">
          Guild name
        </label>
        <input
          id="create-guild-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Guild name"
          className="rounded bg-neutral-800 px-3 py-2 text-sm text-neutral-100 outline-none"
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={closeModal} className="px-3 py-1 text-sm text-neutral-400">
            Cancel
          </button>
          <button
            type="submit"
            disabled={createGuild.isPending || name.trim().length === 0}
            className="rounded bg-indigo-600 px-3 py-1 text-sm font-medium text-white disabled:opacity-50"
          >
            Create
          </button>
        </div>
        {createGuild.isError && (
          <p role="alert" className="text-xs text-red-400">
            Failed to create guild.
          </p>
        )}
      </form>
    </div>
  );
}
