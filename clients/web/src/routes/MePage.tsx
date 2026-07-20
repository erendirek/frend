import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";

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
    return <p className="text-sm text-neutral-400">Loading profile…</p>;
  }

  if (isError || !user) {
    return (
      <p role="alert" className="text-sm text-red-400">
        Failed to load your profile.
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-neutral-800 bg-neutral-950 p-6">
      <div>
        <h2 className="text-xl font-semibold text-neutral-100">Welcome, {user.username}</h2>
        <p className="text-sm text-neutral-400">{user.email}</p>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => refreshMutation.mutate()}
          disabled={refreshMutation.isPending}
          className="rounded bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-100 disabled:opacity-50"
        >
          Refresh session
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="rounded bg-red-600/80 px-4 py-2 text-sm font-medium text-white hover:bg-red-600"
        >
          Log out
        </button>
      </div>
      {refreshMutation.isError && (
        <p role="alert" className="text-sm text-red-400">
          {refreshMutation.error.message}
        </p>
      )}
      <Link to="/app" className="text-sm text-indigo-400 underline">
        Go to chat
      </Link>
    </section>
  );
}
