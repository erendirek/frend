import { useChannels } from "../lib/useChannels";
import type { VoiceConnectDetails } from "../lib/voiceConnection";
import MessageArea from "./MessageArea";
import VoiceChannelPanel from "./VoiceChannelPanel";

interface ChannelAreaProps {
  guildId: string | null;
  channelId: string | null;
  join: (channelId: string, details: VoiceConnectDetails) => Promise<void>;
  leave: () => void;
  toggleMute: () => void;
}

// Branches between the text-channel view (MessageArea) and the voice-channel
// view (VoiceChannelPanel) based on the selected channel's `kind` — the only
// place that needs the distinction beyond the sidebar's icon
// (ChannelListItem).
export default function ChannelArea({
  guildId,
  channelId,
  join,
  leave,
  toggleMute,
}: ChannelAreaProps) {
  const { data: channels } = useChannels(guildId);
  const channel = channels?.find((candidate) => candidate.id === channelId);

  if (guildId && channelId && channel?.kind === "voice") {
    return (
      <VoiceChannelPanel
        guildId={guildId}
        channelId={channelId}
        join={join}
        leave={leave}
        toggleMute={toggleMute}
      />
    );
  }

  return <MessageArea channelId={channelId} />;
}
