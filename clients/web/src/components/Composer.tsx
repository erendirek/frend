import type { FormEvent, KeyboardEvent } from "react";

import { useSendMessage } from "../lib/useSendMessage";
import { useChatUiStore } from "../store/chatUiStore";
import Button from "./Button";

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
    <form onSubmit={handleSubmit} className="flex gap-2 border-t border-border-subtle p-3">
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
        className="flex-1 resize-none rounded bg-surface-raised px-3 py-2 text-sm text-text-primary outline-none placeholder:text-text-faint"
      />
      <Button type="submit" disabled={draft.trim().length === 0}>
        Send
      </Button>
      {sendMessage.isError && (
        <p role="alert" className="self-center text-xs text-danger-text">
          Failed to send — try again.
        </p>
      )}
    </form>
  );
}
