import type { Task, Scan } from "./model.ts";
export const extension = location.protocol === "chrome-extension:";
export function channel() {
  let target: chrome.scripting.InjectionTarget | undefined;
  let run = 0;
  const frame = () => document.querySelector("iframe")?.contentWindow;
  async function request(task: Task, id = run): Promise<Scan | undefined> {
    if (!extension) {
      const execute = frame()?.accessLens;
      if (!execute) throw Error("예제 화면을 불러오지 못했습니다.");
      // iframe의 Error는 상위 창의 Error와 생성자가 다릅니다.
      try {
        return await execute(task);
      } catch (error) {
        if (error && typeof error === "object" && "message" in error)
          throw Error(String(error.message));
        throw error;
      }
    }
    if (task.kind === "scan") {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (id !== run) return;
      if (!tab?.id || !tab.url?.match(/^https?:/))
        throw Error("일반 웹페이지에서 AccessLens 아이콘을 누른 후 다시 검사하세요.");
      const [{ documentId, result: ready }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => typeof window.accessLens === "function",
      });
      if (id !== run) return;
      if (!documentId) throw Error("검사할 문서를 찾을 수 없습니다.");
      target = { tabId: tab.id, documentIds: [documentId] };
      if (!ready) await chrome.scripting.executeScript({ target, files: ["axe.min.js", "engine.js"] });
    }
    if (id !== run || !target) return;
    const [response] = await chrome.scripting.executeScript({
      target,
      args: [task],
      func: async (message: Task) => {
        try {
          if (!window.accessLens) return { error: true };
          return { response: await window.accessLens(message) };
        } catch {
          return { error: true };
        }
      },
    });
    if (!response?.result || response.result.error)
      throw Error("화면을 검사하지 못했습니다. 페이지를 새로고침하고 다시 시도하세요.");
    return response.result.response;
  }
  return {
    async send(task: Task) {
      const id = ++run;
      let timer = 0;
      try {
        const data = await Promise.race([
          request(task, id),
          new Promise<never>((_, reject) => {
            timer = window.setTimeout(
              () => reject(Error("검사 시간이 초과됐습니다. 다시 검사하세요.")),
              20000,
            );
          }),
        ]);
        if (id !== run) return;
        return data;
      } finally {
        clearTimeout(timer);
      }
    },
    release() {
      run++;
      void request({ kind: "dispose" }).catch(() => {});
      target = undefined;
    },
  };
}
