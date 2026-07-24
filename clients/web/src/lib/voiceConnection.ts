export interface VoiceConnectDetails {
  voiceToken: string;
  mediaUrl: string;
  iceServers: string[];
}

type ClientOp =
  | { op: "IDENTIFY"; d: { voice_token: string } }
  | { op: "OFFER"; d: { sdp: RTCSessionDescriptionInit } }
  | { op: "ANSWER"; d: { sdp: RTCSessionDescriptionInit } }
  | { op: "LEAVE" };

type ServerEvent =
  | { op: "READY" }
  | { op: "ANSWER"; d: { sdp: RTCSessionDescriptionInit } }
  | { op: "RENEGOTIATE_OFFER"; d: { sdp: RTCSessionDescriptionInit } }
  | { op: "ERROR"; d: { message: string } };

interface VoiceConnectionCallbacks {
  onRemoteStream: (stream: MediaStream) => void;
  onConnected: () => void;
  onError: (message: string) => void;
}

// Owns the live WebRTC + WebSocket connection to services/media for one
// voice channel (see services/media/src/signaling.rs for the authoritative
// protocol). Not a React hook itself, mirrors lib/gateway.ts's Gateway class
// — lib/useVoiceConnection.ts wraps it for React lifecycle.
export class VoiceConnection {
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private closedIntentionally = false;

  constructor(private readonly callbacks: VoiceConnectionCallbacks) {}

  async connect({
    voiceToken,
    mediaUrl,
    iceServers,
  }: VoiceConnectDetails): Promise<void> {
    this.closedIntentionally = false;

    let localStream: MediaStream;
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      this.callbacks.onError("Microphone permission was denied.");
      return;
    }
    this.localStream = localStream;

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: iceServers }],
    });
    this.pc = pc;
    pc.ontrack = (event) => {
      this.callbacks.onRemoteStream(event.streams[0]);
    };

    const [micTrack] = localStream.getAudioTracks();
    pc.addTransceiver(micTrack, {
      direction: "sendonly",
      streams: [localStream],
    });

    // Built up front and sent once READY arrives — non-trickle ICE (ADR
    // 0007): the offer already carries every gathered candidate, so there's
    // no separate candidate-exchange step to race against the server's
    // wait-for-offer window.
    const offer = await this.createLocalDescription(() => pc.createOffer());

    const ws = new WebSocket(mediaUrl);
    this.ws = ws;
    ws.onopen = () => {
      this.send({ op: "IDENTIFY", d: { voice_token: voiceToken } });
    };
    ws.onmessage = (event) => {
      void this.handleMessage(event, offer);
    };
    ws.onclose = () => this.handleClose();
  }

  setMuted(muted: boolean) {
    this.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }

  disconnect() {
    this.closedIntentionally = true;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.send({ op: "LEAVE" });
    }
    this.ws?.close();
    this.cleanupResources();
  }

  private async handleMessage(
    event: MessageEvent,
    offer: RTCSessionDescriptionInit,
  ) {
    const serverEvent = JSON.parse(event.data as string) as ServerEvent;
    switch (serverEvent.op) {
      case "READY":
        this.send({ op: "OFFER", d: { sdp: offer } });
        break;
      case "ANSWER":
        await this.pc?.setRemoteDescription(serverEvent.d.sdp);
        this.callbacks.onConnected();
        break;
      case "RENEGOTIATE_OFFER":
        await this.acceptRenegotiateOffer(serverEvent.d.sdp);
        break;
      case "ERROR":
        this.closedIntentionally = true;
        this.callbacks.onError(serverEvent.d.message);
        this.ws?.close();
        this.cleanupResources();
        break;
    }
  }

  private async acceptRenegotiateOffer(offer: RTCSessionDescriptionInit) {
    const pc = this.pc;
    if (!pc) {
      return;
    }
    await pc.setRemoteDescription(offer);
    const answer = await this.createLocalDescription(() => pc.createAnswer());
    this.send({ op: "ANSWER", d: { sdp: answer } });
  }

  // Runs `makeDescription` (createOffer/createAnswer), applies it via
  // setLocalDescription, then waits for ICE gathering to finish — non-trickle
  // ICE means every candidate must already be embedded before this
  // description is sent (ADR 0007).
  private async createLocalDescription(
    makeDescription: () => Promise<RTCSessionDescriptionInit>,
  ): Promise<RTCSessionDescriptionInit> {
    const pc = this.pc!;
    const description = await makeDescription();
    await pc.setLocalDescription(description);
    await waitForIceGatheringComplete(pc);
    return { type: pc.localDescription!.type, sdp: pc.localDescription!.sdp };
  }

  private handleClose() {
    if (this.closedIntentionally) {
      return;
    }
    this.callbacks.onError("Voice connection closed unexpectedly.");
    this.cleanupResources();
  }

  private send(op: ClientOp) {
    this.ws?.send(JSON.stringify(op));
  }

  private cleanupResources() {
    this.ws = null;
    this.pc?.close();
    this.pc = null;
    this.localStream?.getTracks().forEach((track) => track.stop());
    this.localStream = null;
  }
}

function waitForIceGatheringComplete(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    function check() {
      if (pc.iceGatheringState === "complete") {
        pc.removeEventListener("icegatheringstatechange", check);
        resolve();
      }
    }
    pc.addEventListener("icegatheringstatechange", check);
  });
}
