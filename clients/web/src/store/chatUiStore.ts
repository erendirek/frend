import { create } from "zustand";

type ModalName =
  | "createGuild"
  | "createChannel"
  | "joinGuild"
  | "guildSettings"
  | "channelSettings"
  | "startDm"
  | "addFriend";

interface ChatUiState {
  selectedGuildId: string | null;
  selectedChannelId: string | null;
  drafts: Record<string, string>;
  isCreateGuildModalOpen: boolean;
  isCreateChannelModalOpen: boolean;
  isJoinGuildModalOpen: boolean;
  isGuildSettingsModalOpen: boolean;
  isChannelSettingsModalOpen: boolean;
  isStartDmModalOpen: boolean;
  isAddFriendModalOpen: boolean;
  isSidebarOverlayOpen: boolean;

  selectGuild: (guildId: string | null) => void;
  selectChannel: (channelId: string | null) => void;
  setDraft: (channelId: string, text: string) => void;
  clearDraft: (channelId: string) => void;
  openModal: (modal: ModalName) => void;
  closeModal: () => void;
  openSidebarOverlay: () => void;
  closeSidebarOverlay: () => void;
  toggleSidebarOverlay: () => void;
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
  isStartDmModalOpen: false,
  isAddFriendModalOpen: false,
};

const modalFlagByName: Record<ModalName, keyof typeof closedModals> = {
  createGuild: "isCreateGuildModalOpen",
  createChannel: "isCreateChannelModalOpen",
  joinGuild: "isJoinGuildModalOpen",
  guildSettings: "isGuildSettingsModalOpen",
  channelSettings: "isChannelSettingsModalOpen",
  startDm: "isStartDmModalOpen",
  addFriend: "isAddFriendModalOpen",
};

export const useChatUiStore = create<ChatUiState>()((set) => ({
  selectedGuildId: null,
  selectedChannelId: null,
  drafts: {},
  isSidebarOverlayOpen: false,
  ...closedModals,

  selectGuild: (guildId) =>
    set({ selectedGuildId: guildId, selectedChannelId: null }),
  // selectChannel(null) happens on every route sync (e.g. landing on a guild
  // with no channel chosen yet) and must not close the mobile drawer before
  // the user has had a chance to pick a channel from it.
  selectChannel: (channelId) =>
    set((state) => ({
      selectedChannelId: channelId,
      isSidebarOverlayOpen:
        channelId !== null ? false : state.isSidebarOverlayOpen,
    })),
  setDraft: (channelId, text) =>
    set((state) => ({ drafts: { ...state.drafts, [channelId]: text } })),
  clearDraft: (channelId) =>
    set((state) => {
      const drafts = { ...state.drafts };
      delete drafts[channelId];
      return { drafts };
    }),
  openModal: (modal) =>
    set({ ...closedModals, [modalFlagByName[modal]]: true }),
  closeModal: () => set(closedModals),
  openSidebarOverlay: () => set({ isSidebarOverlayOpen: true }),
  closeSidebarOverlay: () => set({ isSidebarOverlayOpen: false }),
  toggleSidebarOverlay: () =>
    set((state) => ({ isSidebarOverlayOpen: !state.isSidebarOverlayOpen })),
}));
