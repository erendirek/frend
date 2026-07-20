import { beforeEach, describe, expect, it } from "vitest";

import { useChatUiStore } from "./chatUiStore";

beforeEach(() => {
  useChatUiStore.setState({
    selectedGuildId: null,
    selectedChannelId: null,
    drafts: {},
    isCreateGuildModalOpen: false,
    isCreateChannelModalOpen: false,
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
});
