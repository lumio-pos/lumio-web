import { defineConfig, devices } from "@playwright/test";
import { webOrigin } from "./stack.ts";

export default defineConfig({
  globalSetup: "./global-setup.ts",
  outputDir: "test-results",
  // Twice the default, because Apple silicon runs the API under emulation.
  timeout: 60_000,
  // One account at a time, which keeps a run inside the request limits of the API.
  workers: 1,
  use: {
    baseURL: webOrigin,
    ignoreHTTPSErrors: true,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"], default: false },
    { name: "webkit", use: devices["Desktop Safari"], default: false },
  ],
});
