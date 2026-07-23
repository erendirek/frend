import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { useAuthStore } from "../store/authStore";
import { useChatUiStore } from "../store/chatUiStore";
import { Gateway, type GatewayStatus } from "./gateway";
import { toast } from "./toast";

const WS_URL = import.meta.env.VITE_WS_URL ?? "ws://localhost:8080/gateway";

// Owns the single Gateway instance for the authenticated session: connects
// once an access token exists, tears down on logout/unmount, and keeps the
// gateway's subscribed channel in sync with the chat UI store's selection.
export function useGatewayConnection() {
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((state) => state.accessToken);
  const clearTokens = useAuthStore((state) => state.clearTokens);
  const selectedChannelId = useChatUiStore((state) => state.selectedChannelId);
  const gatewayRef = useRef<Gateway | null>(null);
  const [status, setStatus] = useState<GatewayStatus>("idle");

  useEffect(() => {
    if (!accessToken) {
      return;
    }

    const gateway = new Gateway(queryClient, WS_URL, () => {
      toast.error("Session expired — please log in again.");
      clearTokens();
    });
    gatewayRef.current = gateway;
    const unsubscribe = gateway.onStatusChange(setStatus);
    gateway.connect(accessToken);

    return () => {
      unsubscribe();
      gateway.disconnect();
      gatewayRef.current = null;
    };
  }, [accessToken, queryClient, clearTokens]);

  useEffect(() => {
    gatewayRef.current?.subscribeToChannel(selectedChannelId);
  }, [selectedChannelId]);

  return { status };
}
