import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
  ],
  server: {
    // The API accepts writes from one origin only, so a taken port has to stop
    // the start instead of moving the app to the next one.
    strictPort: true,
    proxy: {
      // The API serves its routes without the /api prefix. The Origin header
      // passes through unchanged, because the API checks it.
      "/api/": {
        target: "http://127.0.0.1:8080",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
  preview: {
    // The preview would take over the proxy above. The browser tests answer the
    // API themselves, and a request that a finished test leaves behind must not
    // reach an API on this machine.
    proxy: {},
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/testing/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
