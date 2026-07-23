import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import Button from "../components/Button";
import Input from "../components/Input";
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
      navigate("/app");
    },
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate();
      }}
      className="flex flex-col gap-4 rounded-lg border border-border-subtle bg-surface-sunken p-6"
    >
      <h2 className="text-xl font-semibold text-text-primary">Log in</h2>
      <div className="flex flex-col gap-1">
        <label htmlFor="login-email" className="text-sm text-text-muted">
          Email
        </label>
        <Input
          id="login-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="login-password" className="text-sm text-text-muted">
          Password
        </label>
        <Input
          id="login-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>
      <Button type="submit" disabled={mutation.isPending}>
        Log in
      </Button>
      {mutation.isError && (
        <p role="alert" className="text-sm text-danger-text">
          {mutation.error.message}
        </p>
      )}
      <p className="text-sm text-text-muted">
        Need an account?{" "}
        <Link to="/register" className="text-accent underline">
          Register
        </Link>
      </p>
    </form>
  );
}
