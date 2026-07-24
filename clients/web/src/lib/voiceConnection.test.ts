import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VoiceConnection } from "./voiceConnection";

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
  remoteDescription: RTCSessionDescriptionInit | null = null;
  closed = false;
  transceivers: { track: FakeMediaStreamTrack; init: unknown }[] = [];
  private gatheringListeners = new Set<() => void>();

  constructor(public config: unknown) {
    FakeRTCPeerConnection.instances.push(this);
  }

  addTransceiver(track: FakeMediaStreamTrack, init: unknown) {
    this.transceivers.push({ track, init });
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

  setRemoteDescription(desc: RTCSessionDescriptionInit) {
    this.remoteDescription = desc;
    return Promise.resolve();
  }

  addEventListener(type: string, listener: () => void) {
    if (type === "icegatheringstatechange") {
      this.gatheringListeners.add(listener);
    }
  }

  removeEventListener(type: string, listener: () => void) {
    if (type === "icegatheringstatechange") {
      this.gatheringListeners.delete(listener);
    }
  }

  completeIceGathering() {
    this.iceGatheringState = "complete";
    this.gatheringListeners.forEach((listener) => listener());
  }

  close() {
    this.closed = true;
  }

  emitTrack(stream: FakeMediaStream) {
    this.ontrack?.({ streams: [stream] });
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

function lastPc() {
  return FakeRTCPeerConnection.instances[
    FakeRTCPeerConnection.instances.length - 1
  ];
}

function lastSocket() {
  return FakeWebSocket.instances[FakeWebSocket.instances.length - 1];
}

function sentOps(socket: FakeWebSocket) {
  return socket.sent.map((raw) => JSON.parse(raw));
}

const getUserMedia = vi.fn();

beforeEach(() => {
  FakeRTCPeerConnection.instances = [];
  FakeWebSocket.instances = [];
  getUserMedia.mockReset();
  getUserMedia.mockResolvedValue(new FakeMediaStream());
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("RTCPeerConnection", FakeRTCPeerConnection);
  vi.stubGlobal("WebSocket", FakeWebSocket);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const details = {
  voiceToken: "vt-1",
  mediaUrl: "ws://localhost:7880/voice",
  iceServers: ["stun:stun.l.google.com:19302"],
};

describe("VoiceConnection", () => {
  it("gets a mic track, adds a sendonly transceiver, and identifies once the socket opens", async () => {
    const connection = new VoiceConnection({
      onRemoteStream: vi.fn(),
      onConnected: vi.fn(),
      onError: vi.fn(),
    });

    await connection.connect(details);
    lastSocket().triggerOpen();

    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(lastPc().transceivers).toHaveLength(1);
    expect(lastPc().transceivers[0].init).toMatchObject({
      direction: "sendonly",
    });
    expect(sentOps(lastSocket())).toEqual([
      { op: "IDENTIFY", d: { voice_token: "vt-1" } },
    ]);
  });

  it("sends OFFER on READY and calls onConnected once ANSWER arrives", async () => {
    const onConnected = vi.fn();
    const connection = new VoiceConnection({
      onRemoteStream: vi.fn(),
      onConnected,
      onError: vi.fn(),
    });

    await connection.connect(details);
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({ op: "READY" });

    expect(sentOps(lastSocket())).toContainEqual({
      op: "OFFER",
      d: { sdp: { type: "offer", sdp: "fake-offer-sdp" } },
    });
    expect(onConnected).not.toHaveBeenCalled();

    lastSocket().triggerMessage({
      op: "ANSWER",
      d: { sdp: { type: "answer", sdp: "remote-answer-sdp" } },
    });
    await Promise.resolve();

    expect(onConnected).toHaveBeenCalledOnce();
    expect(lastPc().remoteDescription).toEqual({
      type: "answer",
      sdp: "remote-answer-sdp",
    });
  });

  it("waits for ICE gathering to complete before sending the offer", async () => {
    getUserMedia.mockResolvedValue(new FakeMediaStream());
    const connection = new VoiceConnection({
      onRemoteStream: vi.fn(),
      onConnected: vi.fn(),
      onError: vi.fn(),
    });

    const connectPromise = connection.connect(details);
    // Gathering hasn't completed yet — force it into "gathering" before the
    // class checks, by draining microtasks up to the point it would ask.
    await Promise.resolve();
    const pc = lastPc();
    pc.iceGatheringState = "gathering";

    // connect() is still awaiting createLocalDescription's gathering wait.
    let resolved = false;
    void connectPromise.then(() => {
      resolved = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(resolved).toBe(false);

    pc.completeIceGathering();
    await connectPromise;
    expect(resolved).toBe(true);
  });

  it("accepts a RENEGOTIATE_OFFER and replies with ANSWER", async () => {
    const connection = new VoiceConnection({
      onRemoteStream: vi.fn(),
      onConnected: vi.fn(),
      onError: vi.fn(),
    });

    await connection.connect(details);
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({ op: "READY" });
    lastSocket().triggerMessage({
      op: "ANSWER",
      d: { sdp: { type: "answer", sdp: "remote-answer-sdp" } },
    });
    await Promise.resolve();

    lastSocket().triggerMessage({
      op: "RENEGOTIATE_OFFER",
      d: { sdp: { type: "offer", sdp: "renegotiate-offer-sdp" } },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(sentOps(lastSocket())).toContainEqual({
      op: "ANSWER",
      d: { sdp: { type: "answer", sdp: "fake-answer-sdp" } },
    });
  });

  it("forwards a remote track to onRemoteStream", async () => {
    const onRemoteStream = vi.fn();
    const connection = new VoiceConnection({
      onRemoteStream,
      onConnected: vi.fn(),
      onError: vi.fn(),
    });

    await connection.connect(details);
    const remoteStream = new FakeMediaStream();
    lastPc().emitTrack(remoteStream);

    expect(onRemoteStream).toHaveBeenCalledWith(remoteStream);
  });

  it("reports an error and does not open a socket when the mic permission is denied", async () => {
    getUserMedia.mockRejectedValue(new Error("denied"));
    const onError = vi.fn();
    const connection = new VoiceConnection({
      onRemoteStream: vi.fn(),
      onConnected: vi.fn(),
      onError,
    });

    await connection.connect(details);

    expect(onError).toHaveBeenCalledWith("Microphone permission was denied.");
    expect(FakeWebSocket.instances).toHaveLength(0);
  });

  it("closes the socket and reports the error when the server sends ERROR", async () => {
    const onError = vi.fn();
    const connection = new VoiceConnection({
      onRemoteStream: vi.fn(),
      onConnected: vi.fn(),
      onError,
    });

    await connection.connect(details);
    lastSocket().triggerOpen();
    lastSocket().triggerMessage({
      op: "ERROR",
      d: { message: "invalid or expired voice token" },
    });

    expect(onError).toHaveBeenCalledWith("invalid or expired voice token");
    expect(lastPc().closed).toBe(true);
  });

  it("reports an error on an unexpected close", async () => {
    const onError = vi.fn();
    const connection = new VoiceConnection({
      onRemoteStream: vi.fn(),
      onConnected: vi.fn(),
      onError,
    });

    await connection.connect(details);
    lastSocket().triggerOpen();
    lastSocket().onclose?.();

    expect(onError).toHaveBeenCalledWith(
      "Voice connection closed unexpectedly.",
    );
  });

  it("setMuted toggles the local mic track's enabled flag", async () => {
    const connection = new VoiceConnection({
      onRemoteStream: vi.fn(),
      onConnected: vi.fn(),
      onError: vi.fn(),
    });
    const stream = new FakeMediaStream();
    getUserMedia.mockResolvedValue(stream);

    await connection.connect(details);
    connection.setMuted(true);
    expect(stream.getAudioTracks()[0].enabled).toBe(false);

    connection.setMuted(false);
    expect(stream.getAudioTracks()[0].enabled).toBe(true);
  });

  it("disconnect sends LEAVE, closes the peer connection, and stops local tracks", async () => {
    const connection = new VoiceConnection({
      onRemoteStream: vi.fn(),
      onConnected: vi.fn(),
      onError: vi.fn(),
    });
    const stream = new FakeMediaStream();
    getUserMedia.mockResolvedValue(stream);

    await connection.connect(details);
    lastSocket().triggerOpen();
    connection.disconnect();

    expect(sentOps(lastSocket())).toContainEqual({ op: "LEAVE" });
    expect(lastPc().closed).toBe(true);
    expect(stream.getTracks().every((track) => track.stopped)).toBe(true);
  });

  it("disconnect does not report an error even though it closes the socket", async () => {
    const onError = vi.fn();
    const connection = new VoiceConnection({
      onRemoteStream: vi.fn(),
      onConnected: vi.fn(),
      onError,
    });

    await connection.connect(details);
    lastSocket().triggerOpen();
    connection.disconnect();

    expect(onError).not.toHaveBeenCalled();
  });
});
