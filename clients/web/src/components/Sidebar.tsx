import { useChatUiStore } from "../store/chatUiStore";
import ChannelList from "./ChannelList";
import DmList from "./DmList";
import GuildList from "./GuildList";

export default function Sidebar() {
  const isOverlayOpen = useChatUiStore((state) => state.isSidebarOverlayOpen);
  const closeSidebarOverlay = useChatUiStore(
    (state) => state.closeSidebarOverlay,
  );
  const selectedGuildId = useChatUiStore((state) => state.selectedGuildId);

  return (
    <>
      {isOverlayOpen && (
        <div
          data-testid="sidebar-overlay-backdrop"
          aria-hidden
          onClick={closeSidebarOverlay}
          className="absolute inset-0 z-30 bg-overlay md:hidden"
        />
      )}
      <aside
        className={`shrink-0 bg-surface-sunken md:static md:flex ${
          isOverlayOpen ? "flex absolute inset-y-0 left-0 z-40" : "hidden"
        }`}
      >
        <div className="flex w-[72px] shrink-0 flex-col overflow-y-auto border-r border-border-subtle">
          <GuildList />
        </div>
        <div className="flex w-56 shrink-0 flex-col overflow-y-auto border-r border-border-subtle p-3">
          {selectedGuildId === "dm" || selectedGuildId === "friends" ? (
            <DmList />
          ) : (
            <ChannelList />
          )}
        </div>
      </aside>
    </>
  );
}
