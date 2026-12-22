import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  timeout: 45000,
  expect: { timeout: 12000 },
  use: {
    baseURL: "http://127.0.0.1:5174",
    channel: process.env.PLAYWRIGHT_CHANNEL || "chrome",
  },
  webServer: {
    command: "pnpm dev --port 5174",
    url: "http://127.0.0.1:5174",
    env: { AEGIS_PROXY_TARGET: "http://127.0.0.1:18001" },
    reuseExistingServer: false,
  },
});
