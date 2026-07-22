import { useState } from "react";
import type { FormEvent } from "react";

import { useCreateChannel } from "../lib/useCreateChannel";
import { useChatUiStore } from "../store/chatUiStore";
import Button from "./Button";
import Input from "./Input";
import Modal from "./Modal";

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
    <Modal open onClose={closeModal} title="Create a channel">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label htmlFor="create-channel-name" className="sr-only">
          Channel name
        </label>
        <Input
          id="create-channel-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Channel name"
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={closeModal}>
            Cancel
          </Button>
          <Button type="submit" disabled={createChannel.isPending || name.trim().length === 0}>
            Create
          </Button>
        </div>
        {createChannel.isError && (
          <p role="alert" className="text-xs text-danger-text">
            Failed to create channel.
          </p>
        )}
      </form>
    </Modal>
  );
}
