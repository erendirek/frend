import type { GatewayStatus } from "../lib/gateway";

const LABELS: Record<GatewayStatus, string> = {
  idle: "Idle",
  connecting: "Connecting…",
  open: "Connected",
  reconnecting: "Reconnecting…",
  closed: "Disconnected",
};

const DOT_COLORS: Record<GatewayStatus, string> = {
  idle: "bg-neutral-500",
  connecting: "bg-yellow-500",
  open: "bg-green-500",
  reconnecting: "bg-yellow-500",
  closed: "bg-red-500",
};

interface ConnectionStatusProps {
  status: GatewayStatus;
}

export default function ConnectionStatus({ status }: ConnectionStatusProps) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-neutral-400">
      <span aria-hidden className={`h-2 w-2 rounded-full ${DOT_COLORS[status]}`} />
      {LABELS[status]}
    </span>
  );
}
