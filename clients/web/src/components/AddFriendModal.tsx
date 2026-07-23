import { useState } from "react";

import { toast } from "../lib/toast";
import { useSendFriendRequest } from "../lib/useSendFriendRequest";
import { useUserLookup } from "../lib/useUserLookup";
import { useChatUiStore } from "../store/chatUiStore";
import Avatar from "./Avatar";
import Button from "./Button";
import Input from "./Input";
import Modal from "./Modal";

export default function AddFriendModal() {
  const isOpen = useChatUiStore((state) => state.isAddFriendModalOpen);
  const closeModal = useChatUiStore((state) => state.closeModal);
  const [username, setUsername] = useState("");
  const { data: user, isFetching, isSuccess } = useUserLookup(username);
  const sendRequest = useSendFriendRequest();

  if (!isOpen) {
    return null;
  }

  const handleClose = () => {
    setUsername("");
    closeModal();
  };

  const handleSend = (userId: string) => {
    sendRequest.mutate(userId, {
      onSuccess: () => {
        toast.success("Friend request sent");
        handleClose();
      },
    });
  };

  const trimmedUsername = username.trim();

  return (
    <Modal open onClose={handleClose} title="Add friend">
      <div className="flex flex-col gap-3">
        <label htmlFor="add-friend-username" className="sr-only">
          Username
        </label>
        <Input
          id="add-friend-username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          placeholder="Enter an exact username"
          autoFocus
        />
        {isFetching && (
          <p className="px-1 text-sm text-text-faint">Looking up…</p>
        )}
        {trimmedUsername.length > 0 && !isFetching && isSuccess && !user && (
          <p className="px-1 text-sm text-text-faint">No user found.</p>
        )}
        {sendRequest.isError && (
          <p role="alert" className="px-1 text-sm text-danger-text">
            Failed to send friend request.
          </p>
        )}
        {user && (
          <div className="flex items-center justify-between gap-2 rounded px-2 py-1">
            <span className="flex min-w-0 items-center gap-2">
              <Avatar seed={user.username} size={20} />
              <span className="truncate text-sm text-text-primary">
                {user.username}
              </span>
            </span>
            <Button onClick={() => handleSend(user.id)} disabled={sendRequest.isPending}>
              Send request
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
