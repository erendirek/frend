import { create } from "zustand";

interface ChatUiState {
  selectedGuildId: string | null;
  selectedChannelId: string | null;
  drafts: Record<string, string>;
  isCreateGuildModalOpen: boolean;
  isCreateChannelModalOpen: boolean;

  selectGuild: (guildId: string | null) => void;
  selectChannel: (channelId: string | null) => void;
  setDraft: (channelId: string, text: string) => void;
  clearDraft: (channelId: string) => void;
  openModal: (modal: "createGuild" | "createChannel") => void;
  closeModal: () => void;
}

// Pure UI state per ADR 0004 — only ids and text, never the fetched
// Guild/Channel/Message objects themselves. Server data always lives in the
// TanStack Query cache; this store just tracks what the user has selected.
// Not persisted: selection/drafts are ephemeral, unlike authStore's session.
export const useChatUiStore = create<ChatUiState>()((set) => ({
  selectedGuildId: null,
  selectedChannelId: null,
  drafts: {},
  isCreateGuildModalOpen: false,
  isCreateChannelModalOpen: false,

  selectGuild: (guildId) =>
    set({ selectedGuildId: guildId, selectedChannelId: null }),
  selectChannel: (channelId) => set({ selectedChannelId: channelId }),
  setDraft: (channelId, text) =>
    set((state) => ({ drafts: { ...state.drafts, [channelId]: text } })),
  clearDraft: (channelId) =>
    set((state) => {
      const drafts = { ...state.drafts };
      delete drafts[channelId];
      return { drafts };
    }),
  openModal: (modal) =>
    set(
      modal === "createGuild"
        ? { isCreateGuildModalOpen: true }
        : { isCreateChannelModalOpen: true },
    ),
  closeModal: () =>
    set({ isCreateGuildModalOpen: false, isCreateChannelModalOpen: false }),
}));
