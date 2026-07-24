import { create } from "zustand";

export type VoiceStatus = "idle" | "connecting" | "connected" | "error";

interface VoiceState {
  channelId: string | null;
  status: VoiceStatus;
  isMuted: boolean;
  error: string | null;

  setConnecting: (channelId: string) => void;
  setConnected: () => void;
  setError: (message: string) => void;
  reset: () => void;
  setMuted: (isMuted: boolean) => void;
}

// Pure client state per ADR 0004 — the actual RTCPeerConnection/WebSocket
// live in lib/voiceConnection.ts (owned by lib/useVoiceConnection.ts), never
// here. This store only tracks what the UI needs to render: which channel
// we're connected/connecting to, the connection status, and whether we're
// muted. Not persisted — a voice call doesn't survive a page reload.
export const useVoiceStore = create<VoiceState>()((set) => ({
  channelId: null,
  status: "idle",
  isMuted: false,
  error: null,

  setConnecting: (channelId) =>
    set({ channelId, status: "connecting", error: null }),
  setConnected: () => set({ status: "connected" }),
  setError: (message) => set({ status: "error", error: message }),
  reset: () =>
    set({ channelId: null, status: "idle", isMuted: false, error: null }),
  setMuted: (isMuted) => set({ isMuted }),
}));
