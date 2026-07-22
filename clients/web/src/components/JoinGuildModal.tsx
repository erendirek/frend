import { useState } from "react";
import type { FormEvent } from "react";

import { toast } from "../lib/toast";
import { useJoinGuild } from "../lib/useJoinGuild";
import { useChatUiStore } from "../store/chatUiStore";
import Button from "./Button";
import Input from "./Input";
import Modal from "./Modal";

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
        toast.success("Joined guild");
        setGuildId("");
        closeModal();
      },
    });
  };

  return (
    <Modal open onClose={closeModal} title="Join a server">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label htmlFor="join-guild-id" className="sr-only">
          Guild ID
        </label>
        <Input
          id="join-guild-id"
          value={guildId}
          onChange={(event) => setGuildId(event.target.value)}
          placeholder="Guild ID"
        />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={closeModal}>
            Cancel
          </Button>
          <Button type="submit" disabled={joinGuild.isPending || guildId.trim().length === 0}>
            Join
          </Button>
        </div>
        {joinGuild.isError && (
          <p role="alert" className="text-xs text-danger-text">
            Failed to join guild.
          </p>
        )}
      </form>
    </Modal>
  );
}
