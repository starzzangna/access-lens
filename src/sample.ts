import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./engine.ts";
import axeUrl from "axe-core/axe.min.js?url";

// 예제만 단독으로 열 때는 검사 엔진을 요청하지 않습니다.
const run = window.accessLens;
let loading: Promise<void> | undefined;
function loadAxe() {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = axeUrl;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = undefined;
      script.remove();
      reject(Error("검사 엔진을 불러오지 못했습니다. 다시 시도하세요."));
    };
    document.head.append(script);
  });
}
window.accessLens = async (task) => {
  if (!run) throw Error("예제 화면을 다시 불러오세요.");
  if (task.kind === "scan" && !window.axe) {
    loading ??= loadAxe();
    await loading;
  }
  return run(task);
};
function byId(id: string) {
  const element = document.getElementById(id);
  if (!element) throw Error(id);
  return element;
}
const fixed = new URLSearchParams(location.search).get("fix")?.split(",") ?? [];
if (fixed.includes("image-alt")) byId("cover").setAttribute("alt", "바다를 바라보는 야외 수영장");
if (fixed.includes("color-contrast")) byId("place").classList.add("fixed");
if (fixed.includes("button-name")) byId("wish").setAttribute("aria-label", "관심 숙소");
if (fixed.includes("aria-valid-attr-value")) byId("features").setAttribute("aria-expanded", "false");
byId("wish").onclick = () =>
  byId("wish").setAttribute(
    "aria-pressed",
    String(byId("wish").getAttribute("aria-pressed") !== "true"),
  );
for (const [id, target] of [
  ["features", "amenities"],
  ["reserve", "booking"],
]) {
  byId(id).onclick = () => {
    const panel = byId(target);
    panel.hidden = !panel.hidden;
    byId(id).setAttribute("aria-expanded", String(!panel.hidden));
  };
}
