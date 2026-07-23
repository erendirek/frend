import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { useStartDm } from "../lib/useStartDm";
import { useUserSearch } from "../lib/useUserSearch";
import { useChatUiStore } from "../store/chatUiStore";
import Avatar from "./Avatar";
import Input from "./Input";
import Modal from "./Modal";

export default function UserSearchModal() {
  const isOpen = useChatUiStore((state) => state.isStartDmModalOpen);
  const closeModal = useChatUiStore((state) => state.closeModal);
  const [query, setQuery] = useState("");
  const { data: results, isFetching, isError } = useUserSearch(query);
  const startDm = useStartDm();
  const navigate = useNavigate();

  if (!isOpen) {
    return null;
  }

  const handleClose = () => {
    setQuery("");
    closeModal();
  };

  const handleSelect = (userId: string) => {
    startDm.mutate(userId, {
      onSuccess: (dm) => {
        setQuery("");
        closeModal();
        navigate(`/app/dm/${dm.id}`);
      },
    });
  };

  const trimmedQuery = query.trim();

  return (
    <Modal open onClose={handleClose} title="New direct message">
      <div className="flex flex-col gap-3">
        <label htmlFor="user-search-query" className="sr-only">
          Search users
        </label>
        <Input
          id="user-search-query"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by username"
          autoFocus
        />
        {isFetching && (
          <p className="px-1 text-sm text-text-faint">Searching…</p>
        )}
        {isError && (
          <p role="alert" className="px-1 text-sm text-danger-text">
            Failed to search users.
          </p>
        )}
        {trimmedQuery.length > 0 && !isFetching && results?.length === 0 && (
          <p className="px-1 text-sm text-text-faint">No users found.</p>
        )}
        <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
          {results?.map((user) => (
            <li key={user.id}>
              <button
                type="button"
                onClick={() => handleSelect(user.id)}
                disabled={startDm.isPending}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm text-text-primary hover:bg-surface-raised"
              >
                <Avatar seed={user.username} size={20} />
                <span className="truncate">{user.username}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
