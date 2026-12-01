import { defineConfig, devices } from "@playwright/test";

const useProductionServer = process.env.E2E_USE_PRODUCTION === "1";
const baseURL = "http://127.0.0.1:5173";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    permissions: ["microphone"],
    launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] },
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: useProductionServer ? "pnpm start" : "pnpm dev",
    url: baseURL,
    reuseExistingServer: !process.env.CI && !useProductionServer,
    timeout: 120_000,
  },
});
