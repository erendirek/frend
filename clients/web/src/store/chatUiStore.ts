import { create } from "zustand";

type ModalName =
  | "createGuild"
  | "createChannel"
  | "joinGuild"
  | "guildSettings"
  | "channelSettings";

interface ChatUiState {
  selectedGuildId: string | null;
  selectedChannelId: string | null;
  drafts: Record<string, string>;
  isCreateGuildModalOpen: boolean;
  isCreateChannelModalOpen: boolean;
  isJoinGuildModalOpen: boolean;
  isGuildSettingsModalOpen: boolean;
  isChannelSettingsModalOpen: boolean;

  selectGuild: (guildId: string | null) => void;
  selectChannel: (channelId: string | null) => void;
  setDraft: (channelId: string, text: string) => void;
  clearDraft: (channelId: string) => void;
  openModal: (modal: ModalName) => void;
  closeModal: () => void;
}

// Pure UI state per ADR 0004 — only ids and text, never the fetched
// Guild/Channel/Message objects themselves. Server data always lives in the
// TanStack Query cache; this store just tracks what the user has selected.
// Not persisted: selection/drafts are ephemeral, unlike authStore's session.
const closedModals = {
  isCreateGuildModalOpen: false,
  isCreateChannelModalOpen: false,
  isJoinGuildModalOpen: false,
  isGuildSettingsModalOpen: false,
  isChannelSettingsModalOpen: false,
};

const modalFlagByName: Record<ModalName, keyof typeof closedModals> = {
  createGuild: "isCreateGuildModalOpen",
  createChannel: "isCreateChannelModalOpen",
  joinGuild: "isJoinGuildModalOpen",
  guildSettings: "isGuildSettingsModalOpen",
  channelSettings: "isChannelSettingsModalOpen",
};

export const useChatUiStore = create<ChatUiState>()((set) => ({
  selectedGuildId: null,
  selectedChannelId: null,
  drafts: {},
  ...closedModals,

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
  openModal: (modal) => set({ ...closedModals, [modalFlagByName[modal]]: true }),
  closeModal: () => set(closedModals),
}));
