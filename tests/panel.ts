import { expect, type CDPSession } from "@playwright/test";

// Chromium의 사이드 패널은 Playwright의 일반 탭 목록에 포함되지 않습니다.
// 테스트 프로필 안에서만 해당 확장의 패널 문서에 연결합니다.
export async function connectPanel(browser: CDPSession, id: string) {
  const findPanel = async () => {
    const { targetInfos } = await browser.send("Target.getTargets");
    return targetInfos.find((t) => t.type === "page" && t.url === `chrome-extension://${id}/index.html`);
  };
  await expect.poll(findPanel).toBeDefined();
  const panel = await findPanel();
  if (!panel) throw Error("검사 패널이 닫혔습니다.");
  const { sessionId } = await browser.send("Target.attachToTarget", {
    targetId: panel.targetId,
    flatten: false,
  });
  let sequence = 0;
  function evaluate(expression: string) {
    const requestId = ++sequence;
    return new Promise<string>((resolve, reject) => {
      function cleanup() {
        clearTimeout(timer);
        browser.off("Target.receivedMessageFromTarget", receive);
      }
      function receive(event: { sessionId: string; message: string }) {
        if (event.sessionId !== sessionId) return;
        const message = JSON.parse(event.message);
        if (message.id !== requestId) return;
        cleanup();
        const error = message.error?.message ?? message.result?.exceptionDetails?.exception?.description;
        if (error) reject(Error(error));
        else resolve(message.result.result.value);
      }
      const timer = setTimeout(() => {
        cleanup();
        reject(Error("패널 응답 시간 초과"));
      }, 4000);
      browser.on("Target.receivedMessageFromTarget", receive);
      browser
        .send("Target.sendMessageToTarget", {
          sessionId,
          message: JSON.stringify({
            id: requestId,
            method: "Runtime.evaluate",
            params: { expression, returnByValue: true },
          }),
        })
        .catch((error) => {
          cleanup();
          reject(error);
        });
    });
  }
  const text = () => evaluate('document.body?.innerText ?? ""');
  await expect.poll(text).toContain("검사 시작");
  await expect
    .poll(() => evaluate("String(innerWidth > 0 && document.documentElement.scrollWidth <= innerWidth)"))
    .toBe("true");
  return {
    text,
    click: async (label: string) => {
      const clicked = await evaluate(`(() => {
        const button=Array.from(document.querySelectorAll("button")).find(el =>
          !el.disabled && el.getClientRects().length && (el.getAttribute("aria-label") || el.innerText).includes(${JSON.stringify(label)})
        );
        if(!button) return "";
        button.click();
        return "ok";
      })()`);
      expect(clicked, `사이드 패널 버튼 · ${label}`).toBe("ok");
    },
  };
}
