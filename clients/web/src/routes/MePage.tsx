import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { apiClient } from "../lib/apiClient";
import { useMe } from "../lib/useMe";
import { useAuthStore } from "../store/authStore";

export default function MePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refreshToken = useAuthStore((state) => state.refreshToken);
  const setTokens = useAuthStore((state) => state.setTokens);
  const clearTokens = useAuthStore((state) => state.clearTokens);
  const { data: user, isPending, isError } = useMe();

  const refreshMutation = useMutation({
    mutationFn: async () => {
      if (!refreshToken) {
        throw new Error("No refresh token available");
      }
      const { data, error } = await apiClient.POST("/auth/refresh", {
        body: { refresh_token: refreshToken },
      });
      if (error || !data) {
        throw new Error("Session refresh failed — please log in again");
      }
      return data;
    },
    onSuccess: (tokens) => {
      setTokens({ accessToken: tokens.access_token, refreshToken: tokens.refresh_token });
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: () => {
      clearTokens();
      navigate("/login");
    },
  });

  const handleLogout = async () => {
    if (refreshToken) {
      await apiClient.POST("/auth/logout", { body: { refresh_token: refreshToken } });
    }
    clearTokens();
    queryClient.removeQueries({ queryKey: ["me"] });
    navigate("/login");
  };

  if (isPending) {
    return <p>Loading profile…</p>;
  }

  if (isError || !user) {
    return <p role="alert">Failed to load your profile.</p>;
  }

  return (
    <section>
      <h2>Welcome, {user.username}</h2>
      <p>{user.email}</p>
      <button type="button" onClick={() => refreshMutation.mutate()} disabled={refreshMutation.isPending}>
        Refresh session
      </button>
      <button type="button" onClick={handleLogout}>
        Log out
      </button>
      {refreshMutation.isError && <p role="alert">{refreshMutation.error.message}</p>}
    </section>
  );
}
