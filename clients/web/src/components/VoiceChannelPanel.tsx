import { Mic, MicOff, PhoneOff, Volume2 } from "lucide-react";

import { useGuildMembers } from "../lib/useGuildMembers";
import { useJoinVoice } from "../lib/useJoinVoice";
import { useVoicePresence } from "../lib/useVoicePresence";
import type { VoiceConnectDetails } from "../lib/voiceConnection";
import { useVoiceStore } from "../store/voiceStore";
import Avatar from "./Avatar";
import Button from "./Button";

interface VoiceChannelPanelProps {
  guildId: string;
  channelId: string;
  join: (channelId: string, details: VoiceConnectDetails) => Promise<void>;
  leave: () => void;
  toggleMute: () => void;
}

// The voice-channel equivalent of MessageArea+Composer: no message history,
// just a join/leave/mute control surface and who else is currently in the
// call. The actual WebRTC connection is owned by useVoiceConnection (see
// routes/ChatLayout.tsx, which mounts it once and passes join/leave/
// toggleMute down here) — this component only triggers it and reads its
// status back from voiceStore.
export default function VoiceChannelPanel({
  guildId,
  channelId,
  join,
  leave,
  toggleMute,
}: VoiceChannelPanelProps) {
  const activeChannelId = useVoiceStore((state) => state.channelId);
  const status = useVoiceStore((state) => state.status);
  const isMuted = useVoiceStore((state) => state.isMuted);
  const error = useVoiceStore((state) => state.error);
  const { data: members } = useGuildMembers(guildId);
  const { data: presentUserIds } = useVoicePresence(channelId);
  const joinVoice = useJoinVoice(channelId);

  const isHere = activeChannelId === channelId;
  const isConnectedHere = isHere && status === "connected";
  const isConnectingHere = isHere && status === "connecting";

  const handleJoin = () => {
    joinVoice.mutate(undefined, {
      onSuccess: (data) => {
        void join(channelId, {
          voiceToken: data.voice_token,
          mediaUrl: data.media_url,
          iceServers: data.ice_servers,
        });
      },
    });
  };

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
      <Volume2 aria-hidden size={40} className="text-text-faint" />

      {!isConnectedHere && (
        <Button
          onClick={handleJoin}
          disabled={joinVoice.isPending || isConnectingHere}
        >
          {isConnectingHere ? "Connecting…" : "Join Voice"}
        </Button>
      )}

      {isConnectedHere && (
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={toggleMute}
            className="inline-flex items-center gap-1.5"
          >
            {isMuted ? (
              <MicOff aria-hidden size={16} />
            ) : (
              <Mic aria-hidden size={16} />
            )}
            {isMuted ? "Unmute" : "Mute"}
          </Button>
          <Button
            variant="destructive"
            onClick={leave}
            className="inline-flex items-center gap-1.5"
          >
            <PhoneOff aria-hidden size={16} />
            Leave
          </Button>
        </div>
      )}

      {joinVoice.isError && (
        <p role="alert" className="text-xs text-danger-text">
          Failed to request a voice token.
        </p>
      )}
      {isHere && status === "error" && error && (
        <p role="alert" className="text-xs text-danger-text">
          {error}
        </p>
      )}

      <ul className="flex flex-col gap-1.5">
        {presentUserIds?.map((userId) => {
          const member = members?.find(
            (candidate) => candidate.user_id === userId,
          );
          return (
            <li
              key={userId}
              className="flex items-center gap-2 text-sm text-text-muted"
            >
              <Avatar seed={member?.username ?? userId} size={20} />
              {member?.username ?? userId}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
