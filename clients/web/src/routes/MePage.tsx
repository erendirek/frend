import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";

import Avatar from "../components/Avatar";
import Button from "../components/Button";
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
    return <p className="text-sm text-text-muted">Loading profile…</p>;
  }

  if (isError || !user) {
    return (
      <p role="alert" className="text-sm text-danger-text">
        Failed to load your profile.
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border-subtle bg-surface-sunken p-6">
      <div className="flex items-center gap-3">
        <Avatar seed={user.username} size={48} />
        <div>
          <h2 className="text-xl font-semibold text-text-primary">Welcome, {user.username}</h2>
          <p className="text-sm text-text-muted">{user.email}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button onClick={() => refreshMutation.mutate()} disabled={refreshMutation.isPending}>
          Refresh session
        </Button>
        <Button variant="destructive" onClick={handleLogout}>
          Log out
        </Button>
      </div>
      {refreshMutation.isError && (
        <p role="alert" className="text-sm text-danger-text">
          {refreshMutation.error.message}
        </p>
      )}
      <Link to="/app" className="text-sm text-accent underline">
        Go to chat
      </Link>
    </section>
  );
}
