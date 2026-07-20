import ChannelList from "./ChannelList";
import GuildList from "./GuildList";

export default function Sidebar() {
  return (
    <aside className="flex w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-neutral-800 bg-neutral-950 p-3">
      <GuildList />
      <ChannelList />
    </aside>
  );
}
