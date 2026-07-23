import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import Button from "../components/Button";
import Input from "../components/Input";
import { apiClient } from "../lib/apiClient";
import { useAuthStore } from "../store/authStore";

export default function RegisterPage() {
  const navigate = useNavigate();
  const setTokens = useAuthStore((state) => state.setTokens);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const mutation = useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST("/auth/register", {
        body: { username, email, password },
      });
      if (error || !data) {
        throw new Error("Registration failed — username/email may already be taken");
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
      <h2 className="text-xl font-semibold text-text-primary">Register</h2>
      <div className="flex flex-col gap-1">
        <label htmlFor="register-username" className="text-sm text-text-muted">
          Username
        </label>
        <Input
          id="register-username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          required
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="register-email" className="text-sm text-text-muted">
          Email
        </label>
        <Input
          id="register-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="register-password" className="text-sm text-text-muted">
          Password
        </label>
        <Input
          id="register-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>
      <Button type="submit" disabled={mutation.isPending}>
        Create account
      </Button>
      {mutation.isError && (
        <p role="alert" className="text-sm text-danger-text">
          {mutation.error.message}
        </p>
      )}
      <p className="text-sm text-text-muted">
        Already have an account?{" "}
        <Link to="/login" className="text-accent underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
