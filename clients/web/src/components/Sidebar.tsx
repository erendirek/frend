import ChannelList from "./ChannelList";
import GuildList from "./GuildList";

export default function Sidebar() {
  return (
    <aside className="flex shrink-0 bg-surface-sunken">
      <div className="flex w-[72px] shrink-0 flex-col overflow-y-auto border-r border-border-subtle">
        <GuildList />
      </div>
      <div className="flex w-56 shrink-0 flex-col overflow-y-auto border-r border-border-subtle p-3">
        <ChannelList />
      </div>
    </aside>
  );
}
