import { test } from "node:test";
import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { compare, report, htmlReport, type Finding, type Scan } from "../src/model.ts";
const f = (target: string): Finding => ({
  rule: "image-alt",
  impact: "critical",
  title: "이미지",
  help: "",
  url: "",
  target,
  slot: 0,
});
const scan = (...targets: string[]): Scan => ({
  site: "검사",
  page: "https://demo.test/",
  time: "",
  version: "",
  elapsed: 1,
  issues: targets.map(f),
  review: [],
  passes: [],
  frames: 0,
  order: [],
});
test("동일 규칙의 다른 요소와 순서 변경을 구분한다", () => {
  const base = scan("#a", "#b"),
    now = scan("#b", "#c");
  deepEqual(compare(base, now), {
    resolved: [f("#a")],
    remaining: [f("#b")],
    added: [f("#c")],
    uncertain: [],
  });
  equal(compare(base, scan("#b", "#a")).resolved.length, 0);
});
test("자동 판정이 보류된 요소를 해소로 집계하지 않는다", () => {
  const now = scan();
  now.review = [f("#a")];
  const changes = compare(scan("#a"), now);
  equal(changes.resolved.length, 0);
  equal(changes.uncertain.length, 1);
});
test("페이지가 다른 결과는 비교하지 않는다", () =>
  throws(() => compare(scan(), { ...scan(), page: "other" })));
test("보고서에서 페이지 문자열을 일반 텍스트로 보존하고 확인 상태를 기록한다", () => {
  const now = scan("a<b");
  now.site = '제주 <사진> & "풍경"';
  const data = report(now, now, ["keyboard"]);
  equal(data.manual.filter((x) => x.checked).length, 1);
  const html = htmlReport(data);
  ok(html.includes("&lt;사진&gt; &amp; &quot;풍경&quot;"));
  ok(html.includes("a&lt;b"));
  ok(!html.includes("<img"));
});
