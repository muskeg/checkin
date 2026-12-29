import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.js",
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:3115",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { viewport: { width: 1280, height: 800 } },
    },
    {
      name: "phone",
      use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: "node e2e/start-server.js",
    port: 3115,
    reuseExistingServer: false,
    env: {
      PORT: "3115",
      DATA_FILE: "/tmp/checkin-phase0-e2e.json",
      CALLSIGNS_API_BASE: "http://127.0.0.1:3116/",
    },
  },
});
