import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  cacheDir:
    process.env.AEGIS_PROXY_TARGET === "http://127.0.0.1:18001"
      ? "node_modules/.vite-playwright"
      : undefined,
  plugins: [react(), tailwind()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    host: "127.0.0.1",
    strictPort: true,
    proxy: {
      "/api": {
        target: process.env.AEGIS_PROXY_TARGET ?? "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
  test: { environment: "jsdom", include: ["src/**/*.test.tsx"] },
});
