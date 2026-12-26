import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
export default defineConfig({
  ...base,
  use: {
    ...base.use,
    launchOptions: { args: ["--use-fake-device-for-media-stream"] },
  },
  testDir: "auth-e2e",
  outputDir: "test-results/auth",
  timeout: 60000,
});
