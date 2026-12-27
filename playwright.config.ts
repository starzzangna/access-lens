import { defineConfig } from "@playwright/test";
export default defineConfig({
  testMatch: "tests/*.spec.ts",
  workers: 1,
  reporter: "list",
  timeout: 30000,
  expect: { timeout: 6000 },
  use: {
    baseURL: "http://127.0.0.1:4251",
    locale: "ko-KR",
    channel: "chromium",
    screenshot: "only-on-failure",
  },
  webServer: {
    command:
      "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4251 --strictPort --bypass-lock",
    url: "http://127.0.0.1:4251",
  },
});
