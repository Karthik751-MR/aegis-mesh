import { defineConfig } from "@playwright/test";
import base from "./playwright.config";
export default defineConfig({
  ...base,
  testDir: "auth-e2e",
  outputDir: "test-results/auth",
  timeout: 60000,
});
