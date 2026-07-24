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
  const [kind, setKind] = useState<"guild" | "voice">("guild");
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
    createChannel.mutate(
      { name: trimmed, kind },
      {
        onSuccess: () => {
          setName("");
          setKind("guild");
          closeModal();
        },
      },
    );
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
        <div role="radiogroup" aria-label="Channel type" className="flex gap-4">
          <label className="flex items-center gap-1.5 text-sm text-text-muted">
            <input
              type="radio"
              name="channel-kind"
              value="guild"
              checked={kind === "guild"}
              onChange={() => setKind("guild")}
            />
            Text
          </label>
          <label className="flex items-center gap-1.5 text-sm text-text-muted">
            <input
              type="radio"
              name="channel-kind"
              value="voice"
              checked={kind === "voice"}
              onChange={() => setKind("voice")}
            />
            Voice
          </label>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={closeModal}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={createChannel.isPending || name.trim().length === 0}
          >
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
