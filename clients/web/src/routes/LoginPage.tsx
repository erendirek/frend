import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { apiClient } from "../lib/apiClient";
import { useAuthStore } from "../store/authStore";

export default function LoginPage() {
  const navigate = useNavigate();
  const setTokens = useAuthStore((state) => state.setTokens);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const mutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST("/auth/login", {
        body: { email, password },
      });
      if (error || !data) {
        throw new Error("Invalid email or password");
      }
      return data;
    },
    onSuccess: (tokens) => {
      setTokens({ accessToken: tokens.access_token, refreshToken: tokens.refresh_token });
      navigate("/me");
    },
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate();
      }}
      className="flex flex-col gap-4 rounded-lg border border-neutral-800 bg-neutral-950 p-6"
    >
      <h2 className="text-xl font-semibold text-neutral-100">Log in</h2>
      <div className="flex flex-col gap-1">
        <label htmlFor="login-email" className="text-sm text-neutral-400">
          Email
        </label>
        <input
          id="login-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
          className="rounded bg-neutral-800 px-3 py-2 text-sm text-neutral-100 outline-none"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="login-password" className="text-sm text-neutral-400">
          Password
        </label>
        <input
          id="login-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          className="rounded bg-neutral-800 px-3 py-2 text-sm text-neutral-100 outline-none"
        />
      </div>
      <button
        type="submit"
        disabled={mutation.isPending}
        className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
      >
        Log in
      </button>
      {mutation.isError && (
        <p role="alert" className="text-sm text-red-400">
          {mutation.error.message}
        </p>
      )}
      <p className="text-sm text-neutral-400">
        Need an account?{" "}
        <Link to="/register" className="text-indigo-400 underline">
          Register
        </Link>
      </p>
    </form>
  );
}
