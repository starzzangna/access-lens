export type Finding = {
  rule: string;
  target: string;
  impact: string;
  title: string;
  help: string;
  url: string;
  ratio?: string;
  slot: number;
};
export type Scan = {
  site: string;
  page: string;
  elapsed: number;
  version: string;
  time: string;
  issues: Finding[];
  review: Finding[];
  passes: { rule: string; title: string }[];
  order: string[];
  frames: number;
};
export type Task =
  { kind: "scan" } | { kind: "show"; slot: number } | { kind: "clear" | "order" | "dispose" };
export type Engine = (task: Task) => Promise<Scan | undefined>;
export type Mode = "review" | "issues" | "passes";
export const manual = [
  [
    "keyboard",
    "키보드만으로 주요 작업 완료",
    "Tab과 Shift+Tab으로 이동하고 Enter·Space·Esc로 조작해 보세요. 초점이 갇히거나 사라지지 않는지 확인하세요.",
  ],
  [
    "meaning",
    "대체 텍스트의 의미",
    "사진이 전달하는 중요한 정보가 문맥에 맞게 설명되는지, 장식 이미지는 읽지 않는지 확인하세요.",
  ],
  [
    "zoom",
    "확대와 화면 재배치",
    "화면을 200% 이상 확대하고 좁은 화면에서 글자와 버튼이 겹치거나 잘리지 않는지 확인하세요.",
  ],
] as const;
export const severity: Record<string, string> = {
  critical: "심각",
  serious: "높음",
  moderate: "보통",
  minor: "낮음",
  unknown: "기타",
};
export const key = (item: Finding) => JSON.stringify([item.rule, item.target]);
export function compare(base: Scan, now: Scan) {
  if (base.page !== now.page) throw Error("서로 다른 페이지는 비교할 수 없습니다.");
  const previous = new Set(base.issues.map(key)),
    present = new Set(now.issues.map(key)),
    pending = new Set(now.review.map(key));
  return {
    resolved: base.issues.filter((f) => !present.has(key(f)) && !pending.has(key(f))),
    uncertain: base.issues.filter((f) => !present.has(key(f)) && pending.has(key(f))),
    added: now.issues.filter((f) => !previous.has(key(f))),
    remaining: now.issues.filter((f) => previous.has(key(f))),
  };
}
export const advice: Record<string, [string, string, string]> = {
  "image-alt": [
    "이미지 대체 텍스트 누락",
    "사진이 전하는 정보를 alt에 적으세요. 순수한 장식이라면 빈 alt를 사용하세요.",
    '<img alt="바다를 바라보는 야외 수영장" …>',
  ],
  "color-contrast": [
    "텍스트 명도 대비 부족",
    "일반 크기 텍스트는 배경과 4.5:1 이상 대비되도록 글자색을 조정하세요.",
    "color: #475569; background: #fff;",
  ],
  "button-name": [
    "버튼의 접근 가능한 이름 누락",
    "아이콘만 있는 버튼에 동작을 설명하는 이름을 제공하세요.",
    '<button aria-label="관심 숙소">…</button>',
  ],
  "aria-valid-attr-value": [
    "ARIA 속성값 오류",
    "상태를 나타내는 ARIA 값은 해당 속성의 규격에 맞게 설정하세요.",
    '<button aria-expanded="false">…</button>',
  ],
  label: [
    "입력 필드 레이블 누락",
    "label의 for와 입력 요소의 id를 일치시키세요.",
    '<label for="guests">투숙 인원</label>',
  ],
  "link-name": [
    "링크 이름 누락",
    "링크의 목적을 알 수 있는 텍스트를 넣으세요.",
    '<a href="/rooms">객실 목록</a>',
  ],
  "html-has-lang": ["문서 언어 누락", "문서에서 사용하는 기본 언어를 명시하세요.", '<html lang="ko">'],
  "aria-valid-attr": [
    "알 수 없는 ARIA 속성",
    "오탈자를 확인하고 지원하는 속성을 사용하세요.",
    '<button aria-label="닫기">…</button>',
  ],
};
export function report(base: Scan, now: Scan, checks: string[]) {
  return {
    scope: "최상위 문서 · axe-core WCAG A/AA 자동 검사와 수동 검토. 접근성 인증이 아닙니다.",
    base,
    now,
    changes: compare(base, now),
    manual: manual.map(([id, title, help]) => ({ title, help, checked: checks.includes(id) })),
  };
}
const escapeHtml = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function htmlReport(data: ReturnType<typeof report>) {
  const { now, base, changes } = data;
  const wrap = (s: string) => `<li>${escapeHtml(s)}</li>`;
  const list = (items: Finding[]) =>
    `<ul>${items.map((f) => wrap([f.title, f.rule, f.target, f.ratio, advice[f.rule]?.[1] || f.help, advice[f.rule]?.[2]].filter(Boolean).join(" · "))).join("") || "<li>없음</li>"}</ul>`;
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;"><title>AccessLens 검사 보고서</title><style>body{font:16px/1.7 system-ui;max-width:850px;margin:auto;padding:24px;color:#21283e;overflow-wrap:anywhere}li{margin:12px 0}h2{border-top:1px solid #bbb;padding-top:16px}</style><h1>AccessLens · ${escapeHtml(now.site)}</h1><p>${escapeHtml(data.scope)} · ${escapeHtml(now.time)} · axe-core ${escapeHtml(now.version)}</p><h2>자동 오류 ${base.issues.length} → ${now.issues.length}건</h2><h3>남은 오류</h3>${list(changes.remaining)}<h3>신규</h3>${list(changes.added)}<h3>더 이상 감지되지 않음</h3>${list(changes.resolved)}<h3>판정 보류로 전환</h3>${list(changes.uncertain)}<h2>자동 판정 보류</h2>${list(now.review)}<h2>수동 검토</h2><ul>${data.manual.map((v) => wrap(`${(v.checked ? "[확인] " : "[미확인] ") + v.title} · ${v.help}`)).join("")}</ul><h2>예상 포커스 순서</h2><ol>${now.order.map(wrap).join("")}</ol><h2>통과 규칙</h2><ul>${now.passes.map((p) => wrap(`${p.rule} · ${p.title}`)).join("")}</ul></html>`;
}
