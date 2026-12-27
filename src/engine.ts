import type Axe from "axe-core";
import ko from "axe-core/locales/ko.json";
import { tabbable } from "tabbable";
import { advice, type Engine, type Finding, type Scan } from "./model.ts";

declare global {
  interface Window {
    accessLens?: Engine;
    axe?: typeof Axe;
  }
}

// 원본 노드는 문서 안에서만 보관하고 패널에는 슬롯 번호로 전달합니다.
const nodes: Element[] = [];
let ordered: HTMLElement[] = [];
let stop: (() => void) | undefined;
let busy = false;
const clear = () => {
  stop?.();
  stop = undefined;
};
function mark(items: Element[], one: boolean) {
  clear();
  if (items.some((el) => !el?.isConnected)) throw Error("요소가 바뀌었습니다. 다시 검사하세요.");
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText =
    "all:initial!important;pointer-events:none!important;position:fixed!important;inset:0!important;z-index:2147483647!important;";
  const root = layer.attachShadow({ mode: "closed" });
  document.documentElement.append(layer);
  const boxes = items.map((_, i) => {
    const box = document.createElement("div"),
      tag = document.createElement("span");
    const color = one ? "#c92843" : "#5642db";
    box.style.cssText = `position:absolute;box-sizing:border-box;outline:3px solid ${color};outline-offset:-2px;border-radius:6px;pointer-events:none`;
    tag.style.cssText = `position:absolute;top:3px;left:3px;border-radius:5px;padding:3px 6px;white-space:nowrap;font:bold 12px/1.2 system-ui;color:white;background:${color}`;
    tag.textContent = one ? "검사 대상" : String(i + 1);
    box.append(tag);
    root.append(box);
    return box;
  });
  const draw = () =>
    items.forEach((item, i) => {
      const r = item.getBoundingClientRect(),
        style = boxes[i].style;
      const tag = boxes[i].firstElementChild as HTMLElement;
      const inside = one && r.height > 85 && r.width > 100;
      // 작은 요소 위에 라벨을 올리면 이웃 문구를 가리므로 테두리만 표시합니다.
      tag.hidden = one && !inside;
      tag.style.top = inside ? "5px" : `${r.top >= 24 ? -22 : r.height + 2}px`;
      tag.style.left = inside
        ? "6px"
        : `${Math.min(0, window.innerWidth - r.left - tag.offsetWidth - 3)}px`;
      Object.assign(style, {
        left: `${r.left}px`,
        top: `${r.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
        display: !item.isConnected || !r.width || !r.height ? "none" : "block",
      });
    });
  let frame = 0;
  const update = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  };
  const resize = new ResizeObserver(update);
  for (const el of items) resize.observe(el);
  const clearByKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") clear();
  };
  window.addEventListener("scroll", update, true);
  window.addEventListener("resize", update);
  window.addEventListener("keydown", clearByKey);
  stop = () => {
    layer.remove();
    resize.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", update, true);
    window.removeEventListener("resize", update);
    window.removeEventListener("keydown", clearByKey);
  };
  if (one && window.top === window)
    items[0].scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  draw();
}
let scannedPage = "";
const path = () => location.origin + location.pathname;
async function scan(): Promise<Scan> {
  clear();
  if (busy) throw Error("이전 검사가 끝나면 다시 시도하세요.");
  busy = true;
  try {
    const axe = window.axe;
    if (!axe) throw Error("검사 엔진을 불러오지 못했습니다. 다시 시도하세요.");
    axe.configure({ noHtml: true, locale: { lang: ko.lang, rules: ko.rules } });
    const start = performance.now();
    const page = path();
    nodes.length = 0;
    ordered = [];
    const results = await axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      iframes: false,
      elementRef: true,
      resultTypes: ["violations", "incomplete"],
    });
    if (page !== path()) throw Error("페이지가 바뀌었습니다. 다시 검사하세요.");
    function rows(group: Axe.Result[]) {
      return group.flatMap((r) =>
        r.nodes.map((n): Finding => {
          const slot = n.element ? nodes.push(n.element) - 1 : -1;
          const data = n.any.find((c) => c.id === "color-contrast")?.data;
          const ratio = data?.contrastRatio
            ? `${String(data.contrastRatio)}:1 · 기준 ${String(data.expectedContrastRatio)}`
            : undefined;
          return {
            rule: r.id,
            title: group === results.incomplete ? r.help : (advice[r.id]?.[0] ?? r.help),
            impact: n.impact ?? r.impact ?? "unknown",
            target: n.target.flat().join(" → "),
            slot,
            url: r.helpUrl,
            help: r.help,
            ratio,
          };
        }),
      );
    }
    ordered = tabbable(document.body).map((e) => e as HTMLElement);
    const issues = rows(results.violations).sort(
      (a, b) => Number(b.rule === "image-alt") - Number(a.rule === "image-alt"),
    );
    scannedPage = page;
    return {
      site: document.title.slice(0, 80) || location.hostname,
      page,
      elapsed: Math.round(performance.now() - start),
      time: new Date().toISOString(),
      version: axe.version,
      issues,
      review: rows(results.incomplete),
      passes: results.passes.map((r) => ({ rule: r.id, title: r.help })),
      order: ordered.map((e) =>
        e.id ? `#${e.id}` : e.localName + (e.getAttribute("role") ? ` [${e.getAttribute("role")}]` : ""),
      ),
      frames: document.querySelectorAll("iframe").length,
    };
  } finally {
    busy = false;
  }
}
window.accessLens = async (task) => {
  if (task.kind === "scan") return scan();
  clear();
  if (task.kind === "dispose") {
    nodes.length = 0;
    ordered = [];
    scannedPage = "";
  }
  if (task.kind === "show" || task.kind === "order") {
    if (busy || path() !== scannedPage) throw Error("페이지가 바뀌었습니다. 다시 검사하세요.");
    mark(task.kind === "show" ? [nodes[task.slot]] : ordered, task.kind === "show");
  }
  return undefined;
};
