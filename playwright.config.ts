import { defineConfig, devices } from "playwright/test";
export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.pw.ts",
  timeout: 30_000,
  workers: 1,
  use: {
    ...devices["Desktop Chrome"],
    channel: "chrome",
    baseURL: "http://127.0.0.1:5196",
    viewport: { width: 1440, height: 1000 },
  },
  projects: [
    {
      name: "runner",
      testMatch: "runner.pw.ts",
      use: { baseURL: "http://127.0.0.1:5195" },
    },
    {
      name: "coaching",
      testMatch: [
        "coaching.pw.ts",
        "tutor.pw.ts",
        "tutor-consent.pw.ts",
        "source-import.pw.ts",
        "focus-workspace.pw.ts",
      ],
      use: { baseURL: "http://127.0.0.1:5197" },
    },
    {
      name: "app",
      testIgnore: [
        "runner.pw.ts",
        "coaching.pw.ts",
        "tutor.pw.ts",
        "tutor-consent.pw.ts",
        "source-import.pw.ts",
        "focus-workspace.pw.ts",
      ],
    },
  ],
  webServer: [
    {
      command: "npm run dev",
      url: "http://127.0.0.1:5195",
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: "npm run dev -- --port 5197",
      url: "http://127.0.0.1:5197",
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        VITE_FIREBASE_API_KEY: "synthetic-api-key",
        VITE_FIREBASE_PROJECT_ID: "synthetic-skillproof",
        VITE_FIREBASE_APP_ID: "1:123456:web:synthetic",
        VITE_APPCHECK_LOCAL_DEBUG: "true",
        VITE_APPCHECK_SITE_KEY: "",
      },
    },
    {
      command: "npm run preview",
      url: "http://127.0.0.1:5196",
      reuseExistingServer: true,
      timeout: 30_000,
    },
  ],
});
