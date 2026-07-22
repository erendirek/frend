import ChannelList from "./ChannelList";
import GuildList from "./GuildList";

export default function Sidebar() {
  return (
    <aside className="flex w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-border-subtle bg-surface-sunken p-3">
      <GuildList />
      <ChannelList />
    </aside>
  );
}
