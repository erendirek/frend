import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { useDeleteGuild } from "../lib/useDeleteGuild";
import { useGuilds } from "../lib/useGuilds";
import { useLeaveGuild } from "../lib/useLeaveGuild";
import { useMe } from "../lib/useMe";
import { useUpdateGuild } from "../lib/useUpdateGuild";
import { useChatUiStore } from "../store/chatUiStore";
import Button from "./Button";
import Input from "./Input";
import Modal from "./Modal";

export default function GuildSettingsModal() {
  const isOpen = useChatUiStore((state) => state.isGuildSettingsModalOpen);
  const guildId = useChatUiStore((state) => state.selectedGuildId);
  const closeModal = useChatUiStore((state) => state.closeModal);
  const selectGuild = useChatUiStore((state) => state.selectGuild);
  const navigate = useNavigate();

  const { data: me } = useMe();
  const { data: guilds } = useGuilds();
  const guild = guilds?.find((candidate) => candidate.id === guildId);

  const [name, setName] = useState(guild?.name ?? "");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const updateGuild = useUpdateGuild(guildId ?? "");
  const deleteGuild = useDeleteGuild(guildId ?? "");
  const leaveGuild = useLeaveGuild(guildId ?? "");

  useEffect(() => {
    if (guild) {
      setName(guild.name);
    }
  }, [guild]);

  if (!isOpen || !guildId || !guild) {
    return null;
  }

  const isOwner = guild.owner_id === me?.id;

  const leaveOrDelete = () => {
    closeModal();
    selectGuild(null);
    navigate("/app");
  };

  const handleRename = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed === guild.name) {
      return;
    }
    updateGuild.mutate(trimmed);
  };

  const handleDelete = () => {
    deleteGuild.mutate(undefined, { onSuccess: leaveOrDelete });
  };

  const handleLeave = () => {
    leaveGuild.mutate(undefined, { onSuccess: leaveOrDelete });
  };

  return (
    <Modal open onClose={closeModal} title="Guild settings">
      {isOwner ? (
        <>
          <form onSubmit={handleRename} className="flex flex-col gap-2">
            <label htmlFor="guild-settings-name" className="sr-only">
              Guild name
            </label>
            <Input
              id="guild-settings-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <Button
              type="submit"
              disabled={updateGuild.isPending || name.trim().length === 0}
              className="self-end"
            >
              Rename
            </Button>
            {updateGuild.isError && (
              <p role="alert" className="text-xs text-red-400">
                Failed to rename guild.
              </p>
            )}
          </form>

          <div className="flex flex-col gap-2 border-t border-neutral-800 pt-3">
            {confirmingDelete ? (
              <>
                <p className="text-xs text-red-400">
                  Delete &quot;{guild.name}&quot;? This cannot be undone.
                </p>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setConfirmingDelete(false)}>
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={handleDelete}
                    disabled={deleteGuild.isPending}
                  >
                    Delete guild
                  </Button>
                </div>
              </>
            ) : (
              <Button
                variant="destructive-link"
                onClick={() => setConfirmingDelete(true)}
                className="self-start"
              >
                Delete guild
              </Button>
            )}
            {deleteGuild.isError && (
              <p role="alert" className="text-xs text-red-400">
                Failed to delete guild.
              </p>
            )}
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-2">
          <Button
            variant="destructive-link"
            onClick={handleLeave}
            disabled={leaveGuild.isPending}
            className="self-start"
          >
            Leave guild
          </Button>
          {leaveGuild.isError && (
            <p role="alert" className="text-xs text-red-400">
              Failed to leave guild.
            </p>
          )}
        </div>
      )}

      <div className="flex justify-end">
        <Button variant="secondary" onClick={closeModal}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
