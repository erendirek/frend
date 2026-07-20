import { defineConfig } from "@playwright/test";

// Both services are started here so `just e2e`/`pnpm e2e` is self-contained —
// no separate justfile orchestration needed. Postgres (`just up`) and its
// migrations must already be applied; this only starts the app processes.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: "http://localhost:5173",
  },
  webServer: [
    {
      command: "cargo run -p frend-api",
      cwd: "../..",
      url: "http://localhost:8080/health",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: "pnpm dev",
      url: "http://localhost:5173",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
