import { useCallback, useEffect, useRef } from "react";

import { useVoiceStore } from "../store/voiceStore";
import { VoiceConnection, type VoiceConnectDetails } from "./voiceConnection";

// Owns the single VoiceConnection instance for the session lifetime (mirrors
// lib/useGatewayConnection.ts's ownership of Gateway) and mirrors its status
// into voiceStore. Meant to be mounted once, high up (ChatLayout), so a call
// survives navigating between channels — join/leave/toggleMute are handed
// down as props to whichever component triggers them (VoiceChannelPanel).
export function useVoiceConnection() {
  const connectionRef = useRef<VoiceConnection | null>(null);
  const audioElementsRef = useRef<Map<MediaStream, HTMLAudioElement>>(
    new Map(),
  );
  const setConnecting = useVoiceStore((state) => state.setConnecting);
  const setConnected = useVoiceStore((state) => state.setConnected);
  const setError = useVoiceStore((state) => state.setError);
  const reset = useVoiceStore((state) => state.reset);
  const setMutedInStore = useVoiceStore((state) => state.setMuted);

  const cleanupAudio = useCallback(() => {
    for (const audio of audioElementsRef.current.values()) {
      audio.pause();
      audio.srcObject = null;
      audio.remove();
    }
    audioElementsRef.current.clear();
  }, []);

  const leave = useCallback(() => {
    connectionRef.current?.disconnect();
    connectionRef.current = null;
    cleanupAudio();
    reset();
  }, [cleanupAudio, reset]);

  const join = useCallback(
    async (channelId: string, details: VoiceConnectDetails) => {
      // Only one voice connection at a time — leave whatever we were in first.
      if (connectionRef.current) {
        connectionRef.current.disconnect();
        connectionRef.current = null;
        cleanupAudio();
      }

      setConnecting(channelId);
      const connection = new VoiceConnection({
        onRemoteStream: (stream) => {
          const audio = document.createElement("audio");
          audio.autoplay = true;
          audio.srcObject = stream;
          document.body.appendChild(audio);
          audioElementsRef.current.set(stream, audio);
        },
        onConnected: () => setConnected(),
        onError: (message) => {
          connectionRef.current = null;
          cleanupAudio();
          setError(message);
        },
      });
      connectionRef.current = connection;
      await connection.connect(details);
    },
    [cleanupAudio, setConnecting, setConnected, setError],
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !useVoiceStore.getState().isMuted;
    connectionRef.current?.setMuted(nextMuted);
    setMutedInStore(nextMuted);
  }, [setMutedInStore]);

  useEffect(() => {
    return () => {
      connectionRef.current?.disconnect();
      connectionRef.current = null;
      cleanupAudio();
    };
  }, [cleanupAudio]);

  return { join, leave, toggleMute };
}
