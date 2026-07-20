import type { FormEvent, KeyboardEvent } from "react";

import { useSendMessage } from "../lib/useSendMessage";
import { useChatUiStore } from "../store/chatUiStore";

interface ComposerProps {
  channelId: string;
}

export default function Composer({ channelId }: ComposerProps) {
  const draft = useChatUiStore((state) => state.drafts[channelId] ?? "");
  const setDraft = useChatUiStore((state) => state.setDraft);
  const clearDraft = useChatUiStore((state) => state.clearDraft);
  const sendMessage = useSendMessage(channelId);

  const submit = () => {
    const content = draft.trim();
    if (!content) {
      return;
    }
    clearDraft(channelId);
    sendMessage.mutate(content);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-2 border-t border-neutral-800 p-3">
      <label htmlFor="composer-input" className="sr-only">
        Message
      </label>
      <textarea
        id="composer-input"
        value={draft}
        onChange={(event) => setDraft(channelId, event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Message…"
        rows={1}
        className="flex-1 resize-none rounded bg-neutral-800 px-3 py-2 text-sm text-neutral-100 outline-none placeholder:text-neutral-500"
      />
      <button
        type="submit"
        disabled={draft.trim().length === 0}
        className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        Send
      </button>
      {sendMessage.isError && (
        <p role="alert" className="self-center text-xs text-red-400">
          Failed to send — try again.
        </p>
      )}
    </form>
  );
}
