import { beforeEach, describe, expect, it } from "vitest";

import { useChatUiStore } from "./chatUiStore";

beforeEach(() => {
  useChatUiStore.setState({
    selectedGuildId: null,
    selectedChannelId: null,
    drafts: {},
    isCreateGuildModalOpen: false,
    isCreateChannelModalOpen: false,
    isJoinGuildModalOpen: false,
    isGuildSettingsModalOpen: false,
    isChannelSettingsModalOpen: false,
    isStartDmModalOpen: false,
    isAddFriendModalOpen: false,
    isSidebarOverlayOpen: false,
  });
});

describe("useChatUiStore", () => {
  it("starts with nothing selected", () => {
    const state = useChatUiStore.getState();
    expect(state.selectedGuildId).toBeNull();
    expect(state.selectedChannelId).toBeNull();
  });

  it("selectGuild sets the guild and clears any selected channel", () => {
    useChatUiStore.getState().selectChannel("channel-1");
    useChatUiStore.getState().selectGuild("guild-1");

    const state = useChatUiStore.getState();
    expect(state.selectedGuildId).toBe("guild-1");
    expect(state.selectedChannelId).toBeNull();
  });

  it("selectChannel sets the channel without touching the guild", () => {
    useChatUiStore.getState().selectGuild("guild-1");
    useChatUiStore.getState().selectChannel("channel-1");

    const state = useChatUiStore.getState();
    expect(state.selectedGuildId).toBe("guild-1");
    expect(state.selectedChannelId).toBe("channel-1");
  });

  it("setDraft/clearDraft manage per-channel drafts independently", () => {
    useChatUiStore.getState().setDraft("channel-1", "hello");
    useChatUiStore.getState().setDraft("channel-2", "world");

    expect(useChatUiStore.getState().drafts).toEqual({
      "channel-1": "hello",
      "channel-2": "world",
    });

    useChatUiStore.getState().clearDraft("channel-1");

    expect(useChatUiStore.getState().drafts).toEqual({ "channel-2": "world" });
  });

  it("openModal/closeModal toggle modal visibility exclusively", () => {
    useChatUiStore.getState().openModal("createGuild");
    expect(useChatUiStore.getState().isCreateGuildModalOpen).toBe(true);
    expect(useChatUiStore.getState().isCreateChannelModalOpen).toBe(false);

    useChatUiStore.getState().closeModal();
    expect(useChatUiStore.getState().isCreateGuildModalOpen).toBe(false);

    useChatUiStore.getState().openModal("createChannel");
    expect(useChatUiStore.getState().isCreateChannelModalOpen).toBe(true);
  });

  it("openModal closes any other open modal (mutually exclusive)", () => {
    useChatUiStore.getState().openModal("createGuild");
    useChatUiStore.getState().openModal("joinGuild");

    const state = useChatUiStore.getState();
    expect(state.isCreateGuildModalOpen).toBe(false);
    expect(state.isJoinGuildModalOpen).toBe(true);
  });

  it("opens guildSettings and channelSettings modals", () => {
    useChatUiStore.getState().openModal("guildSettings");
    expect(useChatUiStore.getState().isGuildSettingsModalOpen).toBe(true);

    useChatUiStore.getState().openModal("channelSettings");
    expect(useChatUiStore.getState().isGuildSettingsModalOpen).toBe(false);
    expect(useChatUiStore.getState().isChannelSettingsModalOpen).toBe(true);
  });

  it("opens the startDm modal", () => {
    useChatUiStore.getState().openModal("startDm");
    expect(useChatUiStore.getState().isStartDmModalOpen).toBe(true);

    useChatUiStore.getState().closeModal();
    expect(useChatUiStore.getState().isStartDmModalOpen).toBe(false);
  });

  it("opens the addFriend modal", () => {
    useChatUiStore.getState().openModal("addFriend");
    expect(useChatUiStore.getState().isAddFriendModalOpen).toBe(true);

    useChatUiStore.getState().closeModal();
    expect(useChatUiStore.getState().isAddFriendModalOpen).toBe(false);
  });

  it("starts with the sidebar overlay closed", () => {
    expect(useChatUiStore.getState().isSidebarOverlayOpen).toBe(false);
  });

  it("openSidebarOverlay/closeSidebarOverlay/toggleSidebarOverlay control the drawer", () => {
    useChatUiStore.getState().openSidebarOverlay();
    expect(useChatUiStore.getState().isSidebarOverlayOpen).toBe(true);

    useChatUiStore.getState().closeSidebarOverlay();
    expect(useChatUiStore.getState().isSidebarOverlayOpen).toBe(false);

    useChatUiStore.getState().toggleSidebarOverlay();
    expect(useChatUiStore.getState().isSidebarOverlayOpen).toBe(true);
    useChatUiStore.getState().toggleSidebarOverlay();
    expect(useChatUiStore.getState().isSidebarOverlayOpen).toBe(false);
  });

  it("selectChannel closes the sidebar overlay when picking a real channel", () => {
    useChatUiStore.getState().openSidebarOverlay();

    useChatUiStore.getState().selectChannel("channel-1");

    expect(useChatUiStore.getState().isSidebarOverlayOpen).toBe(false);
  });

  it("selectChannel(null) does not close the sidebar overlay", () => {
    useChatUiStore.getState().openSidebarOverlay();

    useChatUiStore.getState().selectChannel(null);

    expect(useChatUiStore.getState().isSidebarOverlayOpen).toBe(true);
  });
});
