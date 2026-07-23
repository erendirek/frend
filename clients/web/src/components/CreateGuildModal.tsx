import { useState } from "react";
import type { FormEvent } from "react";

import { useCreateGuild } from "../lib/useCreateGuild";
import { useChatUiStore } from "../store/chatUiStore";
import Button from "./Button";
import Input from "./Input";
import Modal from "./Modal";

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
    <Modal open onClose={closeModal} title="Create a guild">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label htmlFor="create-guild-name" className="sr-only">
          Guild name
        </label>
        <Input
          id="create-guild-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Guild name"
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={closeModal}>
            Cancel
          </Button>
          <Button type="submit" disabled={createGuild.isPending || name.trim().length === 0}>
            Create
          </Button>
        </div>
        {createGuild.isError && (
          <p role="alert" className="text-xs text-danger-text">
            Failed to create guild.
          </p>
        )}
      </form>
    </Modal>
  );
}
