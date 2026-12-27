import { test, expect, chromium } from "@playwright/test";
import { resolve } from "node:path";
import { readFile, cp, writeFile } from "node:fs/promises";

for (const granted of [false, true]) {
  test(
    granted
      ? "확장 패널 · 로컬 문서 주입과 재검사, 탭 변경 시 결과 폐기"
      : "배포본 · 최소 권한 및 검사 권한이 없을 때 차단",
    async ({ browserName }, info) => {
      expect(browserName).toBe("chromium");
      const manifest = JSON.parse(await readFile("extension/manifest.json", "utf8"));
      expect(manifest.permissions).toEqual(["activeTab", "scripting", "sidePanel"]);
      expect(manifest.host_permissions).toBeUndefined();
      let dir = resolve("extension");
      if (granted) {
        // 자동화에서는 브라우저 툴바를 누르지 못하므로 테스트 복사본에만 로컬 서버를 허용합니다.
        dir = info.outputPath("fixture");
        await cp(resolve("extension"), dir, { recursive: true });
        await writeFile(
          `${dir}/manifest.json`,
          JSON.stringify({ ...manifest, host_permissions: ["http://127.0.0.1/*"] }),
        );
      }
      const context = await chromium.launchPersistentContext("", {
        channel: "chromium",
        headless: true,
        args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`],
      });
      try {
        const worker =
          context.serviceWorkers()[0] ??
          (await context.waitForEvent("serviceworker", { timeout: 8000 }));
        const origin = new URL(worker.url()).host;
        const panel = await context.newPage();
        await panel.goto(`chrome-extension://${origin}/index.html`);
        await expect(panel.getByText("현재 탭", { exact: true })).toBeVisible();
        const target = await context.newPage();
        // 대상 페이지에는 검사 엔진을 미리 넣지 않습니다.
        await target.route("**/sample.html", async (route) => {
          const response = await route.fetch();
          await route.fulfill({
            response,
            body: (await response.text()).replace(/<script[^>]*>.*?<\/script>/gs, ""),
          });
        });
        await target.goto("http://127.0.0.1:4251/sample.html");
        await expect(target.locator("script")).toHaveCount(0);
        await panel.setViewportSize({ width: 340, height: 780 });
        await target.bringToFront();
        await panel.getByRole("button", { name: "검사 시작" }).click();
        if (!granted) {
          await expect(panel.getByRole("alert")).toContainText(/확장 아이콘|AccessLens 아이콘/);
          await expect(panel.getByRole("button", { name: "다시 시도" })).toBeVisible();
          return;
        }
        await expect(panel.getByRole("button", { name: /자동 오류 4/ })).toBeVisible();
        expect(await panel.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          340,
        );
        await panel.getByRole("button", { name: /이미지 대체 텍스트/ }).click();
        await expect(target.locator("html>div[aria-hidden]")).toHaveCount(1);
        await panel.getByRole("button", { name: "포커스 순서" }).click();
        await expect(panel.locator("ol li")).toHaveCount(5);
        await target.locator("img").evaluate((el) => el.setAttribute("alt", "제주 수영장"));
        await panel.getByRole("button", { name: "다시 검사" }).click();
        await expect(panel.getByRole("button", { name: /자동 오류 3/ })).toBeVisible();
        await panel.getByRole("button", { name: "검사 결과 비교" }).click();
        await expect(panel.getByRole("dialog")).toContainText("해소 1건");
        await panel.getByRole("button", { name: "닫기" }).click();
        await target.reload();
        await expect(panel.getByRole("button", { name: "검사 시작" })).toBeVisible();
        await panel.getByRole("button", { name: "검사 시작" }).click();
        await expect(panel.getByRole("button", { name: /자동 오류 4/ })).toBeVisible();
        await panel.getByRole("button", { name: "검사 결과 비교" }).click();
        await expect(panel.getByRole("dialog")).toContainText("유지 4건");
        await context.newPage();
        await expect(panel.getByRole("button", { name: "검사 시작" })).toBeVisible();
        await expect(panel.locator(".issue")).toHaveCount(0);
      } finally {
        await context.close();
      }
    },
  );
}
