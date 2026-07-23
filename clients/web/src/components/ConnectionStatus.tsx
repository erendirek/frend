import type { GatewayStatus } from "../lib/gateway";

const LABELS: Record<GatewayStatus, string> = {
  idle: "Idle",
  connecting: "Connecting…",
  open: "Connected",
  reconnecting: "Reconnecting…",
  closed: "Disconnected",
};

const DOT_COLORS: Record<GatewayStatus, string> = {
  idle: "bg-status-idle",
  connecting: "bg-status-connecting",
  open: "bg-status-online",
  reconnecting: "bg-status-connecting",
  closed: "bg-status-offline",
};

interface ConnectionStatusProps {
  status: GatewayStatus;
}

export default function ConnectionStatus({ status }: ConnectionStatusProps) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-text-muted">
      <span aria-hidden className={`h-2 w-2 rounded-full ${DOT_COLORS[status]}`} />
      {LABELS[status]}
    </span>
  );
}
