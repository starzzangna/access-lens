import { defineConfig } from "@playwright/test";
const deployed = process.env.TEST_PAGES === "1";
export default defineConfig({
  testMatch: deployed ? "tests/web.spec.ts" : "tests/*.spec.ts",
  workers: 1,
  reporter: "list",
  timeout: 30000,
  expect: { timeout: 6000 },
  use: {
    baseURL: deployed ? "https://starzzangna.github.io/access-lens/" : "http://127.0.0.1:4251",
    locale: "ko-KR",
    channel: "chromium",
    screenshot: "only-on-failure",
  },
  webServer: deployed
    ? undefined
    : {
        command:
          "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4251 --strictPort --bypass-lock",
        url: "http://127.0.0.1:4251",
      },
});
