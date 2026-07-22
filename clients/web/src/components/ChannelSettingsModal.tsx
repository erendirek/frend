import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { useChannels } from "../lib/useChannels";
import { useDeleteChannel } from "../lib/useDeleteChannel";
import { useGuilds } from "../lib/useGuilds";
import { useMe } from "../lib/useMe";
import { useUpdateChannel } from "../lib/useUpdateChannel";
import { useChatUiStore } from "../store/chatUiStore";

export default function ChannelSettingsModal() {
  const isOpen = useChatUiStore((state) => state.isChannelSettingsModalOpen);
  const guildId = useChatUiStore((state) => state.selectedGuildId);
  const channelId = useChatUiStore((state) => state.selectedChannelId);
  const closeModal = useChatUiStore((state) => state.closeModal);
  const selectChannel = useChatUiStore((state) => state.selectChannel);

  const { data: me } = useMe();
  const { data: guilds } = useGuilds();
  const { data: channels } = useChannels(guildId);
  const guild = guilds?.find((candidate) => candidate.id === guildId);
  const channel = channels?.find((candidate) => candidate.id === channelId);

  const [name, setName] = useState(channel?.name ?? "");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const updateChannel = useUpdateChannel(guildId ?? "", channelId ?? "");
  const deleteChannel = useDeleteChannel(guildId ?? "", channelId ?? "");

  useEffect(() => {
    if (channel) {
      setName(channel.name);
    }
  }, [channel]);

  const isOwner = guild !== undefined && me !== undefined && guild.owner_id === me.id;

  if (!isOpen || !guildId || !channelId || !guild || !channel || !isOwner) {
    return null;
  }

  const handleRename = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed === channel.name) {
      return;
    }
    updateChannel.mutate(trimmed);
  };

  const handleDelete = () => {
    deleteChannel.mutate(undefined, {
      onSuccess: () => {
        closeModal();
        selectChannel(null);
      },
    });
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/50">
      <div className="flex w-80 flex-col gap-3 rounded bg-neutral-900 p-4">
        <h2 className="text-sm font-semibold text-neutral-100">Channel settings</h2>

        <form onSubmit={handleRename} className="flex flex-col gap-2">
          <label htmlFor="channel-settings-name" className="sr-only">
            Channel name
          </label>
          <input
            id="channel-settings-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="rounded bg-neutral-800 px-3 py-2 text-sm text-neutral-100 outline-none"
          />
          <button
            type="submit"
            disabled={updateChannel.isPending || name.trim().length === 0}
            className="self-end rounded bg-indigo-600 px-3 py-1 text-sm font-medium text-white disabled:opacity-50"
          >
            Rename
          </button>
          {updateChannel.isError && (
            <p role="alert" className="text-xs text-red-400">
              Failed to rename channel.
            </p>
          )}
        </form>

        <div className="flex flex-col gap-2 border-t border-neutral-800 pt-3">
          {confirmingDelete ? (
            <>
              <p className="text-xs text-red-400">
                Delete #{channel.name}? This cannot be undone.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="px-3 py-1 text-sm text-neutral-400"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleteChannel.isPending}
                  className="rounded bg-red-600 px-3 py-1 text-sm font-medium text-white disabled:opacity-50"
                >
                  Delete channel
                </button>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="self-start text-sm text-red-400 hover:underline"
            >
              Delete channel
            </button>
          )}
          {deleteChannel.isError && (
            <p role="alert" className="text-xs text-red-400">
              Failed to delete channel.
            </p>
          )}
        </div>

        <div className="flex justify-end">
          <button type="button" onClick={closeModal} className="px-3 py-1 text-sm text-neutral-400">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
