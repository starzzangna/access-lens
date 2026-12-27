import { test, expect, chromium } from "@playwright/test";
import { resolve } from "node:path";
import { readFile } from "node:fs/promises";
import { connectPanel } from "./panel";

const dir = resolve("extension");
const url = "http://127.0.0.1:4251/sample.html";

test("설치본이 상시 사이트 권한을 요구하지 않는다", async () => {
  const manifest = JSON.parse(await readFile(resolve(dir, "manifest.json"), "utf8"));
  expect(manifest.permissions).toEqual(["activeTab", "scripting", "sidePanel"]);
  expect(manifest.host_permissions).toBeUndefined();
  expect(manifest.optional_host_permissions).toBeUndefined();
  expect(manifest.content_scripts).toBeUndefined();
});

test("아이콘 클릭으로 현재 탭 검사, 권한 회수 및 재부여", async () => {
  // 사용자 프로필을 사용하지 않으며 브라우저 제어는 이 테스트의 임시 프로필에서만 허용합니다.
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [
      "--enable-unsafe-extension-debugging",
      `--disable-extensions-except=${dir}`,
      `--load-extension=${dir}`,
    ],
  });
  try {
    const browser = context.browser();
    if (!browser) throw Error("격리된 Chromium에 연결할 수 없습니다.");
    const session = await browser.newBrowserCDPSession();
    const worker =
      context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker", { timeout: 8000 }));
    const id = new URL(worker.url()).host;
    const target = context.pages()[0] ?? (await context.newPage());
    // 호스트 권한을 추가하지 않고, 자체 검사 스크립트가 없는 예제에서 주입을 확인합니다.
    await target.route("**/sample.html", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        body: (await response.text()).replace(/<script[^>]*>.*?<\/script>/gs, ""),
      });
    });
    await target.goto(url);
    await expect(target.locator("script")).toHaveCount(0);
    const access = () =>
      worker.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const panels = await chrome.runtime.getContexts({ contextTypes: ["SIDE_PANEL"] });
        return { url: tab?.url ?? null, panels: panels.length };
      });
    const { targetInfos } = await session.send("Target.getTargets", { filter: [{ type: "tab" }] });
    const tab = targetInfos.find((t) => t.url === url);
    if (!tab) throw Error("검사 대상 탭을 찾지 못했습니다.");
    const action = () => session.send("Extensions.triggerAction", { id, targetId: tab.targetId });
    expect(await access()).toEqual({ url: null, panels: 0 });
    await action();
    await expect
      .poll(access, { message: "아이콘을 누른 탭에서만 주소를 읽고 패널을 열어야 합니다." })
      .toEqual({ url, panels: 1 });
    const panel = await connectPanel(session, id);
    await panel.click("검사 시작");
    await expect.poll(panel.text).toContain("자동 오류 4건");
    for (const rule of ["image-alt", "button-name", "color-contrast", "aria-valid-attr-value"]) {
      expect(await panel.text()).toContain(rule);
    }
    await panel.click("이미지 대체 텍스트");
    await expect(target.locator("html>div[aria-hidden]")).toHaveCount(1);
    await panel.click("포커스 순서");
    await expect.poll(panel.text).toContain("예상 Tab 순서 · 5개");
    await target.locator("img").evaluate((el) => el.setAttribute("alt", "제주 수영장"));
    await panel.click("다시 검사");
    await expect.poll(panel.text).toContain("자동 오류 3건");
    await panel.click("검사 결과 비교");
    await expect.poll(panel.text).toContain("해소 1건");
    await panel.click("닫기");
    await target.reload();
    await expect.poll(panel.text).toContain("검사 시작");
    await panel.click("검사 시작");
    await expect.poll(panel.text).toContain("자동 오류 4건");
    await panel.click("검사 결과 비교");
    await expect.poll(panel.text).toContain("유지 4건");
    await panel.click("닫기");

    const other = await context.newPage();
    await other.goto(url);
    await expect.poll(access).toEqual({ url: null, panels: 1 });
    await expect.poll(panel.text).toContain("검사 시작");
    expect(await panel.text()).not.toContain("image-alt");
    await panel.click("검사 시작");
    await expect.poll(panel.text).toContain("다시 시도");
    await target.bringToFront();
    await expect.poll(access).toEqual({ url, panels: 1 });
    // 다른 출처의 응답은 로컬에서 제공해 별도 서버 없이 권한 회수를 검사합니다.
    const second = "http://127.0.0.1:4253/other";
    await target.route(second, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<!DOCTYPE html><html lang="ko"><title>다른 출처</title><button></button></html>',
      }),
    );
    await target.goto(second);
    await expect.poll(access).toEqual({ url: null, panels: 1 });
    await expect.poll(panel.text).toContain("검사 시작");
    await panel.click("검사 시작");
    await expect.poll(panel.text).toContain("다시 시도");
    await action();
    await expect.poll(access).toEqual({ url: second, panels: 1 });
    await panel.click("다시 시도");
    await expect.poll(panel.text).toContain("button-name");
    await panel.click("검사 결과 비교");
    await expect.poll(panel.text).toContain("유지 1건");
    expect(await panel.text()).toContain("해소 0건");
    expect(await panel.text()).not.toContain("image-alt");
  } finally {
    await context.close();
  }
});
