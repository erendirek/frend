import { beforeEach, describe, expect, it } from "vitest";

import { useVoiceStore } from "./voiceStore";

beforeEach(() => {
  useVoiceStore.setState({
    channelId: null,
    status: "idle",
    isMuted: false,
    error: null,
  });
});

describe("useVoiceStore", () => {
  it("starts idle with nothing selected", () => {
    const state = useVoiceStore.getState();
    expect(state.channelId).toBeNull();
    expect(state.status).toBe("idle");
    expect(state.isMuted).toBe(false);
    expect(state.error).toBeNull();
  });

  it("setConnecting sets the channel, status, and clears any prior error", () => {
    useVoiceStore.getState().setError("boom");
    useVoiceStore.getState().setConnecting("channel-1");

    const state = useVoiceStore.getState();
    expect(state.channelId).toBe("channel-1");
    expect(state.status).toBe("connecting");
    expect(state.error).toBeNull();
  });

  it("setConnected moves status to connected without touching the channel", () => {
    useVoiceStore.getState().setConnecting("channel-1");
    useVoiceStore.getState().setConnected();

    const state = useVoiceStore.getState();
    expect(state.channelId).toBe("channel-1");
    expect(state.status).toBe("connected");
  });

  it("setError records the message and moves status to error", () => {
    useVoiceStore.getState().setConnecting("channel-1");
    useVoiceStore.getState().setError("mic permission denied");

    const state = useVoiceStore.getState();
    expect(state.status).toBe("error");
    expect(state.error).toBe("mic permission denied");
  });

  it("reset returns to idle and clears everything", () => {
    useVoiceStore.getState().setConnecting("channel-1");
    useVoiceStore.getState().setConnected();
    useVoiceStore.getState().setMuted(true);
    useVoiceStore.getState().reset();

    const state = useVoiceStore.getState();
    expect(state.channelId).toBeNull();
    expect(state.status).toBe("idle");
    expect(state.isMuted).toBe(false);
    expect(state.error).toBeNull();
  });

  it("setMuted toggles the muted flag independently of status", () => {
    useVoiceStore.getState().setMuted(true);
    expect(useVoiceStore.getState().isMuted).toBe(true);

    useVoiceStore.getState().setMuted(false);
    expect(useVoiceStore.getState().isMuted).toBe(false);
  });
});
