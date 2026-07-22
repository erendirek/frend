import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { useDeleteGuild } from "../lib/useDeleteGuild";
import { useGuilds } from "../lib/useGuilds";
import { useLeaveGuild } from "../lib/useLeaveGuild";
import { useMe } from "../lib/useMe";
import { useUpdateGuild } from "../lib/useUpdateGuild";
import { useChatUiStore } from "../store/chatUiStore";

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
    <div className="fixed inset-0 flex items-center justify-center bg-black/50">
      <div className="flex w-80 flex-col gap-3 rounded bg-neutral-900 p-4">
        <h2 className="text-sm font-semibold text-neutral-100">Guild settings</h2>

        {isOwner ? (
          <>
            <form onSubmit={handleRename} className="flex flex-col gap-2">
              <label htmlFor="guild-settings-name" className="sr-only">
                Guild name
              </label>
              <input
                id="guild-settings-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="rounded bg-neutral-800 px-3 py-2 text-sm text-neutral-100 outline-none"
              />
              <button
                type="submit"
                disabled={updateGuild.isPending || name.trim().length === 0}
                className="self-end rounded bg-indigo-600 px-3 py-1 text-sm font-medium text-white disabled:opacity-50"
              >
                Rename
              </button>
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
                      disabled={deleteGuild.isPending}
                      className="rounded bg-red-600 px-3 py-1 text-sm font-medium text-white disabled:opacity-50"
                    >
                      Delete guild
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="self-start text-sm text-red-400 hover:underline"
                >
                  Delete guild
                </button>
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
            <button
              type="button"
              onClick={handleLeave}
              disabled={leaveGuild.isPending}
              className="self-start text-sm text-red-400 hover:underline"
            >
              Leave guild
            </button>
            {leaveGuild.isError && (
              <p role="alert" className="text-xs text-red-400">
                Failed to leave guild.
              </p>
            )}
          </div>
        )}

        <div className="flex justify-end">
          <button type="button" onClick={closeModal} className="px-3 py-1 text-sm text-neutral-400">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
