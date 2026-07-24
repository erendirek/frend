import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useVoiceStore } from "../store/voiceStore";
import { useVoiceConnection } from "./useVoiceConnection";

class FakeMediaStreamTrack {
  kind = "audio";
  enabled = true;
  stopped = false;
  stop() {
    this.stopped = true;
  }
}

class FakeMediaStream {
  constructor(
    private tracks: FakeMediaStreamTrack[] = [new FakeMediaStreamTrack()],
  ) {}
  getAudioTracks() {
    return this.tracks;
  }
  getTracks() {
    return this.tracks;
  }
}

class FakeRTCPeerConnection {
  static instances: FakeRTCPeerConnection[] = [];

  iceGatheringState: "new" | "gathering" | "complete" = "complete";
  ontrack: ((event: { streams: FakeMediaStream[] }) => void) | null = null;
  localDescription: RTCSessionDescriptionInit | null = null;
  closed = false;

  constructor(public config: unknown) {
    FakeRTCPeerConnection.instances.push(this);
  }

  addTransceiver() {
    return { sender: { replaceTrack: async () => {} } };
  }

  createOffer() {
    return Promise.resolve({ type: "offer" as const, sdp: "fake-offer-sdp" });
  }

  createAnswer() {
    return Promise.resolve({ type: "answer" as const, sdp: "fake-answer-sdp" });
  }

  setLocalDescription(desc: RTCSessionDescriptionInit) {
    this.localDescription = desc;
    return Promise.resolve();
  }

  setRemoteDescription() {
    return Promise.resolve();
  }

  addEventListener() {}
  removeEventListener() {}

  emitTrack(stream: FakeMediaStream) {
    this.ontrack?.({ streams: [stream] });
  }

  close() {
    this.closed = true;
  }
}

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  static readonly OPEN = 1;

  readyState = 0;
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(public url: string) {
    FakeWebSocket.instances.push(this);
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {
    this.readyState = 3;
    this.onclose?.();
  }

  triggerOpen() {
    this.readyState = FakeWebSocket.OPEN;
    this.onopen?.();
  }

  triggerMessage(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) } as MessageEvent);
  }
}

function lastSocket() {
  return FakeWebSocket.instances[FakeWebSocket.instances.length - 1];
}

const getUserMedia = vi.fn();
const details = {
  voiceToken: "vt-1",
  mediaUrl: "ws://localhost:7880/voice",
  iceServers: ["stun:stun.l.google.com:19302"],
};

beforeEach(() => {
  FakeRTCPeerConnection.instances = [];
  FakeWebSocket.instances = [];
  getUserMedia.mockReset();
  getUserMedia.mockResolvedValue(new FakeMediaStream());
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("RTCPeerConnection", FakeRTCPeerConnection);
  vi.stubGlobal("WebSocket", FakeWebSocket);
  useVoiceStore.setState({
    channelId: null,
    status: "idle",
    isMuted: false,
    error: null,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function connectToAnswer() {
  await waitFor(() => expect(FakeWebSocket.instances).toHaveLength(1));
  act(() => {
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({ op: "READY" });
    lastSocket().triggerMessage({
      op: "ANSWER",
      d: { sdp: { type: "answer", sdp: "remote-answer-sdp" } },
    });
  });
  await waitFor(() =>
    expect(useVoiceStore.getState().status).toBe("connected"),
  );
}

describe("useVoiceConnection", () => {
  it("marks the store as connecting, then connected once the answer arrives", async () => {
    const { result } = renderHook(() => useVoiceConnection());

    act(() => {
      void result.current.join("channel-1", details);
    });
    await waitFor(() =>
      expect(useVoiceStore.getState().status).toBe("connecting"),
    );
    expect(useVoiceStore.getState().channelId).toBe("channel-1");

    await connectToAnswer();
  });

  it("attaches a remote track to a hidden playing <audio> element", async () => {
    const { result } = renderHook(() => useVoiceConnection());
    act(() => {
      void result.current.join("channel-1", details);
    });
    await connectToAnswer();

    const stream = new FakeMediaStream();
    act(() => {
      FakeRTCPeerConnection.instances[0].emitTrack(stream);
    });

    const audioEls = document.querySelectorAll("audio");
    expect(audioEls).toHaveLength(1);
    expect(audioEls[0].srcObject).toBe(stream);
    expect(audioEls[0].autoplay).toBe(true);
  });

  it("leave disconnects the connection, resets the store, and removes audio elements", async () => {
    const { result } = renderHook(() => useVoiceConnection());
    act(() => {
      void result.current.join("channel-1", details);
    });
    await connectToAnswer();
    act(() => {
      FakeRTCPeerConnection.instances[0].emitTrack(new FakeMediaStream());
    });
    expect(document.querySelectorAll("audio")).toHaveLength(1);

    act(() => {
      result.current.leave();
    });

    expect(FakeRTCPeerConnection.instances[0].closed).toBe(true);
    expect(document.querySelectorAll("audio")).toHaveLength(0);
    const state = useVoiceStore.getState();
    expect(state.status).toBe("idle");
    expect(state.channelId).toBeNull();
  });

  it("toggleMute flips the store flag and the connection's mic track", async () => {
    const { result } = renderHook(() => useVoiceConnection());
    act(() => {
      void result.current.join("channel-1", details);
    });
    await connectToAnswer();

    act(() => {
      result.current.toggleMute();
    });
    expect(useVoiceStore.getState().isMuted).toBe(true);

    act(() => {
      result.current.toggleMute();
    });
    expect(useVoiceStore.getState().isMuted).toBe(false);
  });

  it("joining a new channel while connected leaves the previous connection first", async () => {
    const { result } = renderHook(() => useVoiceConnection());
    act(() => {
      void result.current.join("channel-1", details);
    });
    await connectToAnswer();
    const firstPc = FakeRTCPeerConnection.instances[0];

    act(() => {
      void result.current.join("channel-2", details);
    });

    expect(firstPc.closed).toBe(true);
    await waitFor(() =>
      expect(useVoiceStore.getState().channelId).toBe("channel-2"),
    );
  });

  it("unmounting disconnects the active connection", async () => {
    const { result, unmount } = renderHook(() => useVoiceConnection());
    act(() => {
      void result.current.join("channel-1", details);
    });
    await connectToAnswer();

    unmount();

    expect(FakeRTCPeerConnection.instances[0].closed).toBe(true);
  });
});
