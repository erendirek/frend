import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { toast } from "../lib/toast";
import { useChannels } from "../lib/useChannels";
import { useDeleteChannel } from "../lib/useDeleteChannel";
import { useGuilds } from "../lib/useGuilds";
import { useMe } from "../lib/useMe";
import { useUpdateChannel } from "../lib/useUpdateChannel";
import { useChatUiStore } from "../store/chatUiStore";
import Button from "./Button";
import Input from "./Input";
import Modal from "./Modal";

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
      setName(channel.name ?? "");
    }
  }, [channel]);

  const isOwner =
    guild !== undefined && me !== undefined && guild.owner_id === me.id;

  if (!isOpen || !guildId || !channelId || !guild || !channel || !isOwner) {
    return null;
  }

  const handleRename = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed === channel.name) {
      return;
    }
    updateChannel.mutate(trimmed, {
      onSuccess: () => toast.success("Channel renamed"),
    });
  };

  const handleDelete = () => {
    deleteChannel.mutate(undefined, {
      onSuccess: () => {
        toast.success("Channel deleted");
        closeModal();
        selectChannel(null);
      },
    });
  };

  return (
    <Modal open onClose={closeModal} title="Channel settings">
      <form onSubmit={handleRename} className="flex flex-col gap-2">
        <label htmlFor="channel-settings-name" className="sr-only">
          Channel name
        </label>
        <Input
          id="channel-settings-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Button
          type="submit"
          disabled={updateChannel.isPending || name.trim().length === 0}
          className="self-end"
        >
          Rename
        </Button>
        {updateChannel.isError && (
          <p role="alert" className="text-xs text-danger-text">
            Failed to rename channel.
          </p>
        )}
      </form>

      <div className="flex flex-col gap-2 border-t border-border-subtle pt-3">
        {confirmingDelete ? (
          <>
            <p className="text-xs text-danger-text">
              Delete #{channel.name}? This cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                onClick={() => setConfirmingDelete(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleDelete}
                disabled={deleteChannel.isPending}
              >
                Delete channel
              </Button>
            </div>
          </>
        ) : (
          <Button
            variant="destructive-link"
            onClick={() => setConfirmingDelete(true)}
            className="self-start"
          >
            Delete channel
          </Button>
        )}
        {deleteChannel.isError && (
          <p role="alert" className="text-xs text-danger-text">
            Failed to delete channel.
          </p>
        )}
      </div>

      <div className="flex justify-end">
        <Button variant="secondary" onClick={closeModal}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
