import { beforeEach, describe, expect, it } from "vitest";

import { useAuthStore } from "./authStore";

beforeEach(() => {
  localStorage.clear();
  useAuthStore.setState({ accessToken: null, refreshToken: null });
});

describe("useAuthStore", () => {
  it("starts with no session", () => {
    const state = useAuthStore.getState();
    expect(state.accessToken).toBeNull();
    expect(state.refreshToken).toBeNull();
  });

  it("setTokens stores the access and refresh tokens", () => {
    useAuthStore
      .getState()
      .setTokens({ accessToken: "access-1", refreshToken: "refresh-1" });

    const state = useAuthStore.getState();
    expect(state.accessToken).toBe("access-1");
    expect(state.refreshToken).toBe("refresh-1");
  });

  it("clearTokens resets the session", () => {
    useAuthStore
      .getState()
      .setTokens({ accessToken: "access-1", refreshToken: "refresh-1" });
    useAuthStore.getState().clearTokens();

    const state = useAuthStore.getState();
    expect(state.accessToken).toBeNull();
    expect(state.refreshToken).toBeNull();
  });

  it("persists tokens to localStorage", () => {
    useAuthStore
      .getState()
      .setTokens({ accessToken: "access-1", refreshToken: "refresh-1" });

    const raw = localStorage.getItem("frend-auth");
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed.state.accessToken).toBe("access-1");
  });
});
