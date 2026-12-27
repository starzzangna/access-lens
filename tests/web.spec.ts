import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { test, expect, type Page } from "@playwright/test";
const btn = (p: Page, name: string | RegExp) =>
  p.getByRole("button", { name, exact: typeof name === "string" });
async function ready(p: Page) {
  await p.goto("./");
  await expect(btn(p, /자동 오류 4/)).toBeVisible();
}
test("예제는 실제 DOM에서 네 가지 오류를 감지하고 수정 전후를 구분한다", async ({ page }) => {
  await ready(page);
  await expect(page.locator(".issueTitle")).toHaveCount(4);
  await btn(page, /명도 대비/).click();
  await expect(page.locator(".advice")).toContainText("측정 대비");
  await btn(page, "예제 수정").click();
  await expect(btn(page, /자동 오류 3/)).toBeVisible();
  await btn(page, "검사 결과 비교").click();
  await expect(page.getByRole("dialog")).toContainText("해소 1건");
  await page.keyboard.press("Escape");
  await btn(page, "수정 후").click();
  await expect(btn(page, /자동 오류 0/)).toBeVisible();
  await btn(page, "검사 결과 비교").click();
  await expect(page.getByRole("dialog")).toContainText("해소 4건");
  await page.keyboard.press("Escape");
  await btn(page, "수정 전").click();
  await expect(btn(page, /자동 오류 4/)).toBeVisible();
});
test("수동 검토와 검색 초기화, 두 보고서의 실제 파일 내용", async ({ page }) => {
  await ready(page);
  const query = page.getByRole("searchbox");
  await query.fill("없는 결과");
  await expect(page.getByText("일치하는 결과가 없습니다.")).toBeVisible();
  await btn(page, "검색 초기화").click();
  await query.fill("aria-valid-attr-value");
  await expect(page.locator(".issueTitle")).toHaveCount(1);
  await btn(page, /수동 검토/).click();
  await page.getByRole("checkbox").first().check();
  await expect(page.getByText(/직접 확인 1\/3/)).toBeVisible();
  for (const type of ["JSON 데이터", "HTML 보고서"]) {
    await btn(page, "보고서 내보내기").click();
    const downloading = page.waitForEvent("download");
    await btn(page, type).click();
    const file = await downloading;
    const text = await readFile(await file.path(), "utf8");
    if (type.startsWith("JSON")) {
      const data = JSON.parse(text);
      expect(data.manual[0].checked).toBe(true);
      expect(data.now.issues.map((f: { rule: string }) => f.rule).sort()).toEqual([
        "aria-valid-attr-value",
        "button-name",
        "color-contrast",
        "image-alt",
      ]);
      expect(data.now.order).toEqual(["#room", "#price", "#wish", "#features", "#reserve"]);
    } else {
      expect(text).toContain("[확인] 키보드만으로");
      expect(text).toContain("자동 오류 4 → 4건");
      expect(text).not.toContain("<script");
    }
  }
  await btn(page, /통과 규칙/).click();
  await expect(page.locator(".pass").first()).toBeVisible();
});
test("포커스 순서와 실제 Tab 일치, 모달 복귀, 강조 해제", async ({ page }) => {
  await ready(page);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await btn(page, "포커스 순서").press("Enter");
  const example = page.frameLocator("iframe");
  await expect(page.locator(".path li")).toHaveCount(5);
  await expect(example.locator("html>div[aria-hidden]")).toHaveCount(1);
  for (const id of ["room", "price", "wish", "features", "reserve"]) {
    await page.keyboard.press("Tab");
    await expect(example.locator(`#${id}`)).toBeFocused();
  }
  await btn(page, "포커스 순서").press("Space");
  await expect(example.locator("html>div[aria-hidden]")).toHaveCount(0);
  await btn(page, "사용 안내").press("Enter");
  await page.keyboard.press("Escape");
  await expect(btn(page, "사용 안내")).toBeFocused();
  await btn(page, "다시 검사").click();
  await expect(btn(page, /자동 오류 4/)).toBeVisible();
});
test("첫 문서가 로드되지 않아도 다시 시도하면 검사 복구", async ({ page }) => {
  await page.route(
    "**/sample.html*",
    (r) => r.fulfill({ status: 503, body: "Unavailable", contentType: "text/html" }),
    { times: 1 },
  );
  await page.goto("./");
  await expect(page.getByRole("alert")).toBeVisible();
  await btn(page, "다시 시도").click();
  await expect(btn(page, /자동 오류 4/)).toBeVisible();
});
test("검사 도구 WCAG 자동 점검과 320·390·768·1440px 레이아웃", async ({ page }) => {
  await ready(page);
  await page.addScriptTag({ path: resolve("node_modules/axe-core/axe.min.js") });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const sample = page.frameLocator("iframe");
    expect(await sample.locator("body").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (process.env.CAPTURE === "1" && (width === 390 || width === 1440)) {
      await sample.locator("#cover").evaluate((img) => (img as HTMLImageElement).decode());
      await page.screenshot({ path: `docs/view-${width}.png`, fullPage: true });
    }
    const result = await page.evaluate(async () => {
      const audit = await (window as unknown as { axe: typeof import("axe-core") }).axe.run(document, {
        iframes: false,
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      });
      return audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]);
    });
    expect(result).toEqual([]);
  }
});
test("수정 조합 16가지에서 미수정 규칙만 남는다", async ({ page }) => {
  const rules = ["aria-valid-attr-value", "button-name", "color-contrast", "image-alt"];
  for (let mask = 0; mask < 16; mask++) {
    const fixed = rules.filter((_, index) => mask & (1 << index));
    await page.goto(`./sample.html?fix=${fixed.join(",")}`);
    const remaining = await page.evaluate(async () => {
      await document.fonts.ready;
      const result = await window.accessLens?.({ kind: "scan" });
      return result?.issues.map((item) => item.rule).sort();
    });
    expect(remaining, `수정 항목 ${fixed.join(",")}`).toEqual(
      rules.filter((rule) => !fixed.includes(rule)),
    );
  }
});
test("엔진은 검사 시 불러오고 첫 다운로드 실패 후 재시도할 수 있다", async ({ page }) => {
  let requests = 0;
  await page.route("**/axe.min-*.js", async (route) => {
    requests++;
    if (requests === 1) await route.abort();
    else await route.continue();
  });
  await page.goto("./sample.html");
  expect(requests).toBe(0);
  await page.goto("./");
  await expect(page.getByRole("alert")).toContainText("검사 엔진");
  await btn(page, "다시 시도").click();
  await expect(btn(page, /자동 오류 4/)).toBeVisible();
  await btn(page, "다시 검사").click();
  await expect(btn(page, "다시 검사")).toBeEnabled();
  expect(requests).toBe(2);
});
