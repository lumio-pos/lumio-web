import { defineConfig, devices } from "@playwright/test";

const origin = "http://127.0.0.1:4317";
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "mock",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
  ],
  use: {
    baseURL: origin,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    trace: "on-first-retry",
  },
  // CI runs each project in its own job. A new one also goes into the matrix in
  // .github/workflows/ci.yml.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    // The port is not one of Vite's defaults, so a server a developer left
    // running is never tested in place of the build.
    command: "bun run preview --host 127.0.0.1 --port 4317 --strictPort",
    cwd: "..",
    url: origin,
  },
});
