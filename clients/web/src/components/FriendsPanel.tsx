import { useNavigate } from "react-router-dom";

import { useAcceptFriendRequest } from "../lib/useAcceptFriendRequest";
import { useDeclineFriendRequest } from "../lib/useDeclineFriendRequest";
import { useFriends } from "../lib/useFriends";
import { usePendingFriendRequests } from "../lib/usePendingFriendRequests";
import { useStartDm } from "../lib/useStartDm";
import { useUnfriend } from "../lib/useUnfriend";
import { useChatUiStore } from "../store/chatUiStore";
import Avatar from "./Avatar";
import Button from "./Button";

export default function FriendsPanel() {
  const openModal = useChatUiStore((state) => state.openModal);
  const navigate = useNavigate();
  const {
    data: friends,
    isPending: friendsPending,
    isError: friendsError,
  } = useFriends();
  const {
    data: requests,
    isPending: requestsPending,
    isError: requestsError,
  } = usePendingFriendRequests();
  const acceptRequest = useAcceptFriendRequest();
  const declineRequest = useDeclineFriendRequest();
  const unfriend = useUnfriend();
  const startDm = useStartDm();

  const incoming = requests?.filter((r) => !r.requested_by_me) ?? [];
  const outgoing = requests?.filter((r) => r.requested_by_me) ?? [];

  const handleMessage = (userId: string) => {
    startDm.mutate(userId, {
      onSuccess: (dm) => navigate(`/app/dm/${dm.id}`),
    });
  };

  return (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-text-primary">Friends</h1>
        <Button onClick={() => openModal("addFriend")}>Add friend</Button>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          Pending requests
        </h2>
        {requestsPending && <p className="text-sm text-text-faint">Loading…</p>}
        {requestsError && (
          <p className="text-sm text-danger-text">Failed to load requests.</p>
        )}
        {!requestsPending && incoming.length === 0 && outgoing.length === 0 && (
          <p className="text-sm text-text-faint">No pending requests.</p>
        )}
        <ul className="flex flex-col gap-1">
          {incoming.map((request) => (
            <li
              key={request.user.id}
              className="flex items-center justify-between gap-2 rounded px-2 py-1.5"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Avatar seed={request.user.username} size={20} />
                <span className="truncate text-sm text-text-primary">
                  {request.user.username}
                </span>
              </span>
              <span className="flex shrink-0 gap-2">
                <Button
                  onClick={() => acceptRequest.mutate(request.user.id)}
                  disabled={acceptRequest.isPending}
                >
                  Accept
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => declineRequest.mutate(request.user.id)}
                  disabled={declineRequest.isPending}
                >
                  Decline
                </Button>
              </span>
            </li>
          ))}
          {outgoing.map((request) => (
            <li
              key={request.user.id}
              className="flex items-center justify-between gap-2 rounded px-2 py-1.5"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Avatar seed={request.user.username} size={20} />
                <span className="truncate text-sm text-text-primary">
                  {request.user.username}
                </span>
                <span className="shrink-0 text-xs text-text-faint">
                  Pending
                </span>
              </span>
              <Button
                variant="secondary"
                onClick={() => declineRequest.mutate(request.user.id)}
                disabled={declineRequest.isPending}
              >
                Cancel
              </Button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
          Friends
        </h2>
        {friendsPending && <p className="text-sm text-text-faint">Loading…</p>}
        {friendsError && (
          <p className="text-sm text-danger-text">Failed to load friends.</p>
        )}
        {!friendsPending && friends?.length === 0 && (
          <p className="text-sm text-text-faint">
            No friends yet — add one to start a conversation.
          </p>
        )}
        <ul className="flex flex-col gap-1">
          {friends?.map((friend) => (
            <li
              key={friend.user.id}
              className="flex items-center justify-between gap-2 rounded px-2 py-1.5"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Avatar seed={friend.user.username} size={20} />
                <span className="truncate text-sm text-text-primary">
                  {friend.user.username}
                </span>
              </span>
              <span className="flex shrink-0 gap-2">
                <Button
                  onClick={() => handleMessage(friend.user.id)}
                  disabled={startDm.isPending}
                >
                  Message
                </Button>
                <Button
                  variant="destructive-link"
                  onClick={() => unfriend.mutate(friend.user.id)}
                  disabled={unfriend.isPending}
                >
                  Remove
                </Button>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
