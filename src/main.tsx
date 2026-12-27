import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Accessibility,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  Download,
  Eye,
  FileJson,
  FileText,
  GitCompare,
  HelpCircle,
  Keyboard,
  LoaderCircle,
  LocateFixed,
  Monitor,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Search,
  ShieldCheck,
  Timer,
  TriangleAlert,
  X,
} from "lucide-react";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./style.css";
import { channel, extension } from "./transport.ts";
import {
  advice,
  compare,
  htmlReport,
  key,
  manual,
  report,
  severity,
  type Finding,
  type Mode,
  type Scan,
} from "./model.ts";

const transport = channel();
const repairs = ["image-alt", "button-name", "color-contrast", "aria-valid-attr-value"];
const labels = { issues: "자동 오류", review: "수동 검토", passes: "통과 규칙" };
type Dialog = "guide" | "export" | "compare";
const dialogTitles = { guide: "사용 안내", export: "보고서 내보내기", compare: "검사 결과 비교" };
function fitSample(frame: HTMLIFrameElement) {
  const body = frame.contentDocument?.body;
  if (!body || !frame.contentWindow?.accessLens) return;
  const fit = () => {
    frame.style.height = `${Math.ceil(body.getBoundingClientRect().height)}px`;
  };
  const resize = new ResizeObserver(fit);
  fit();
  resize.observe(body);
  frame.contentWindow.addEventListener("pagehide", () => resize.disconnect(), { once: true });
}
function App() {
  const [scan, setScan] = useState<Scan>();
  const [base, setBase] = useState<Scan>();
  const [busy, setBusy] = useState(!extension);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<Mode>("issues");
  const [selected, setSelected] = useState("");
  const [order, setOrder] = useState(false);
  const [filter, setFilter] = useState("");
  const [checks, setChecks] = useState<string[]>([]);
  const [fixed, setFixed] = useState<string[]>([]);
  const [nonce, reload] = useState(0);
  const [dialog, setDialog] = useState<Dialog>("guide");
  const [status, setStatus] = useState("");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const seq = useRef(0);
  const view = useRef<HTMLDivElement>(null);
  const loadTimeout = useRef(0);
  const focusAfter = useRef(false);
  const resultsRef = useRef<HTMLHeadingElement>(null);
  const reset = useCallback((keepBaseline = false) => {
    seq.current++;
    transport.release();
    dialogRef.current?.close();
    if (!keepBaseline) setBase(undefined);
    setScan(undefined);
    setError("");
    setBusy(false);
    setStatus("");
    setOrder(false);
    setChecks([]);
    setFilter("");
    setSelected("");
    setMode("issues");
  }, []);
  useEffect(() => {
    if (!extension) return;
    const invalidate = () => {
      reset();
      setStatus("탭이 바뀌었습니다. 현재 페이지를 검사하세요.");
    };
    function updated(id: number, info: chrome.tabs.OnUpdatedInfo, tab: chrome.tabs.Tab) {
      if (tab.active && id === tab.id && (info.status === "loading" || info.url)) {
        reset(true);
        setStatus("페이지가 변경됐습니다. 다시 검사하면 같은 경로의 기준과 비교합니다.");
      }
    }
    function close() {
      transport.release();
    }
    chrome.tabs.onActivated.addListener(invalidate);
    chrome.tabs.onUpdated.addListener(updated);
    window.addEventListener("pagehide", close);
    return () => {
      chrome.tabs.onActivated.removeListener(invalidate);
      chrome.tabs.onUpdated.removeListener(updated);
      window.removeEventListener("pagehide", close);
    };
  }, [reset]);
  useEffect(() => {
    if (extension || !busy || scan) return;
    loadTimeout.current = window.setTimeout(() => {
      setBusy(false);
      setError("예제 로딩이 지연되고 있습니다.");
    }, 15000);
    return () => clearTimeout(loadTimeout.current);
  }, [busy, scan]);
  async function paint(item?: Finding, highlightOrder = false) {
    const current = seq.current;
    setOrder(highlightOrder);
    try {
      await transport.send(
        highlightOrder
          ? { kind: "order" }
          : item && item.slot >= 0
            ? { kind: "show", slot: item.slot }
            : { kind: "clear" },
      );
    } catch {
      if (current !== seq.current) return;
      setOrder(false);
      setError("대상 요소가 바뀌었거나 권한이 만료됐습니다. 다시 검사하세요.");
    }
  }
  async function inspect() {
    clearTimeout(loadTimeout.current);
    const current = ++seq.current;
    setBusy(true);
    setError("");
    setStatus("");
    setOrder(false);
    setSelected("");
    setFilter("");
    setChecks([]);
    setMode("issues");
    try {
      const next = await transport.send({ kind: "scan" });
      if (current !== seq.current) return;
      if (!next) throw Error("문서가 변경됐습니다. 다시 검사하세요.");
      setScan(next);
      setBase((previous) => (previous?.page === next.page ? previous : next));
      setStatus(`검사 완료 · 자동 오류 ${next.issues.length}건`);
      if (focusAfter.current) {
        focusAfter.current = false;
        requestAnimationFrame(() => resultsRef.current?.focus({ preventScroll: true }));
      }
      if (!extension && next.issues[0]) {
        setSelected(key(next.issues[0]));
        await paint(next.issues[0]);
      }
    } catch (e) {
      if (current !== seq.current) return;
      setScan(undefined);
      setError(
        e instanceof Error && e.message.includes("다시")
          ? e.message
          : extension
            ? "검사 권한이 없습니다. 일반 웹페이지에서 확장 아이콘을 다시 누르세요."
            : "예제 화면 검사에 실패했습니다.",
      );
    } finally {
      if (current === seq.current) setBusy(false);
    }
  }
  function sample(fixes: string[], focus = false) {
    focusAfter.current = focus;
    setBusy(true);
    setError("");
    setScan(undefined);
    setStatus("");
    setFixed(fixes);
    reload((n) => n + 1);
    seq.current++;
  }
  function open(which: Dialog) {
    setDialog(which);
    dialogRef.current?.showModal();
  }
  function toggle(item: Finding, force = false) {
    const active = selected === key(item) && !force;
    setSelected(active ? "" : key(item));
    void paint(active ? undefined : item);
  }
  function switchMode(next: Mode) {
    setMode(next);
    setFilter("");
    setSelected("");
    void paint();
  }
  function download(format: "json" | "html") {
    if (!base || !scan) return;
    const data = report(base, scan, checks);
    const blob = new Blob([format === "html" ? htmlReport(data) : JSON.stringify(data, null, 2)], {
      type: format === "html" ? "text/html;charset=utf-8" : "application/json",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `AccessLens-${scan.time.slice(0, 10)}.${format}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    dialogRef.current?.close();
    setStatus(`${format.toUpperCase()} 다운로드를 요청했습니다.`);
  }
  const diff = base && scan ? compare(base, scan) : null;
  const matches = (s: string) => s.toLowerCase().includes(filter.trim().toLowerCase());
  const items =
    (mode === "issues" ? scan?.issues : scan?.review)?.filter((f) =>
      matches([f.rule, f.target, f.title, severity[f.impact]].join(" ")),
    ) ?? [];
  const pass = scan?.passes.filter((p) => matches(`${p.rule} ${p.title}`)) ?? [];
  const manualRows = manual.filter(([, title, help]) => matches(`${title} ${help}`));
  const totalReview = (scan?.review.length ?? 0) + manual.length;
  const empty =
    mode === "passes" ? !pass.length : !items.length && (mode !== "review" || !manualRows.length);
  return (
    <>
      <header className="top">
        <div className="bar">
          <div className="brand">
            <img src="./mark.svg" width="34" height="34" alt="" />
            AccessLens
          </div>
          <div className="tools">
            <button type="button" className="plain" onClick={() => open("guide")} aria-label="사용 안내">
              <HelpCircle /> <span>사용 안내</span>
            </button>
            <button
              type="button"
              disabled={!scan || busy}
              onClick={() => open("compare")}
              aria-label="검사 결과 비교"
            >
              <GitCompare /> <span>결과 비교</span>
            </button>
            <button
              type="button"
              disabled={!scan || busy}
              onClick={() => open("export")}
              className="dark"
              aria-label="보고서 내보내기"
            >
              <Download /> <span>보고서 내보내기</span>
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="heading">
          <div>
            <div className="title">
              <h1>웹 접근성 검사</h1>
              <span className="pill">{extension ? "현재 탭" : "데모"}</span>
            </div>
            <p className="under">
              {extension
                ? scan?.site || "선택한 탭의 최상위 문서를 검사합니다."
                : "StayFlow · 숙소 상세"}{" "}
              <span className="dot" /> WCAG A·AA{" "}
              {scan && (
                <>
                  {" "}
                  <span className="dot" /> axe-core {scan.version}
                </>
              )}
            </p>
          </div>
          <div className="actions">
            {!extension && (
              <fieldset className="segment" aria-label="예제 버전">
                <button
                  type="button"
                  aria-pressed={!fixed.length}
                  disabled={busy}
                  onClick={() => sample([])}
                >
                  수정 전
                </button>
                <button
                  type="button"
                  aria-pressed={fixed.length === repairs.length}
                  disabled={busy}
                  onClick={() => sample(repairs)}
                >
                  수정 후
                </button>
              </fieldset>
            )}
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={() => (error && !extension ? sample(fixed) : inspect())}
            >
              {busy ? <LoaderCircle className="spin" /> : scan ? <RefreshCw /> : <ScanLine />}
              {busy ? "검사 중" : scan ? "다시 검사" : "검사 시작"}
            </button>
          </div>
        </div>
        <div className="sr" role="status">
          {status}
        </div>
        {error && (
          <div className="alert" role="alert">
            <TriangleAlert />
            {error}
            <button type="button" onClick={() => (extension ? inspect() : sample(fixed))}>
              다시 시도
            </button>
          </div>
        )}
        {extension && !scan && !busy && !error && (
          <div className="welcome">
            <ScanLine size={40} />
            <h2>검사할 페이지를 열어주세요</h2>
            <p>
              사이트에서 확장 아이콘을 누른 후 검사 시작을 선택하세요. 결과는 이 패널에서만 유지됩니다.
            </p>
            <p>{status}</p>
          </div>
        )}
        {(scan || busy) && (
          <>
            <div className="stats">
              {(
                [
                  ["자동 오류", scan?.issues.length, CircleAlert, "red", "건"],
                  ["수동 검토", scan ? totalReview : undefined, Eye, "amber", "건"],
                  ["통과 규칙", scan?.passes.length, CheckCircle2, "green", "개"],
                  ["검사 시간", scan?.elapsed, Timer, "purple", "ms"],
                ] as const
              ).map(([title, value, Icon, color, unit]) => (
                <div key={title}>
                  <div className={`ico ${color}`}>
                    <Icon />
                  </div>
                  <div>
                    <div className="statlabel">{title}</div>
                    <strong>{busy ? "–" : value}</strong> <span>{unit}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className={`workspace${extension ? " compact" : ""}`}>
              <div className="preview" ref={view}>
                <div className="row head">
                  <h2>
                    <Monitor />
                    {extension ? "현재 페이지" : "페이지 미리보기"}
                  </h2>
                  <button
                    type="button"
                    disabled={busy || !scan?.order.length}
                    aria-pressed={order}
                    onClick={() => {
                      setSelected("");
                      void paint(undefined, !order);
                    }}
                  >
                    <Keyboard />
                    포커스 순서
                  </button>
                </div>
                {!extension && (
                  <div className="canvas">
                    <div className="browser">
                      <div className="chrome">
                        <i />
                        <i />
                        <i />
                        <span>stayflow.example / rooms / jeju</span>
                      </div>
                      <iframe
                        title="숙소 상세 검사 예제"
                        key={nonce}
                        src={`./sample.html?fix=${fixed.join(",")}`}
                        onLoad={(e) => {
                          fitSample(e.currentTarget);
                          void inspect();
                        }}
                      />
                    </div>
                  </div>
                )}
                {order && scan && (
                  <div className="path">
                    <strong>예상 Tab 순서 · {scan.order.length}개</strong>
                    <ol>
                      {scan.order.map((label, i) => (
                        <li key={String(i) + label}>
                          {i + 1}. {label}
                        </li>
                      ))}
                    </ol>
                    <p>실제 Tab 키로 순서와 초점 표시를 확인하세요.</p>
                  </div>
                )}
                {!extension && (
                  <div className="hint">
                    <LocateFixed />
                    {order
                      ? "페이지의 번호를 따라 키보드 이동 순서를 확인하세요."
                      : fixed.length
                        ? "예제에 수정 사항을 적용했습니다. 결과 비교에서 확인하세요."
                        : "오류 항목을 선택하면 해당 요소를 표시합니다."}
                  </div>
                )}
              </div>
              <section className="findings" aria-label="검사 결과">
                <div className="head row">
                  <h2 tabIndex={-1} ref={resultsRef}>
                    <ScanLine />
                    검사 결과
                  </h2>
                  {!!fixed.length && !extension && (
                    <button type="button" className="plain" onClick={() => sample([])} disabled={busy}>
                      <RotateCcw />
                      초기화
                    </button>
                  )}
                </div>
                <fieldset className="modes" aria-label="결과 분류">
                  {(["issues", "review", "passes"] as const).map((id, i) => (
                    <button
                      key={id}
                      type="button"
                      disabled={busy}
                      aria-pressed={mode === id}
                      onClick={() => switchMode(id)}
                    >
                      {labels[id]}
                      <b>{busy ? "–" : [scan?.issues.length, totalReview, scan?.passes.length][i]}</b>
                    </button>
                  ))}
                </fieldset>
                {busy ? (
                  <div role="status" className="empty">
                    <LoaderCircle className="spin" />
                    페이지를 검사하고 있습니다.
                  </div>
                ) : (
                  scan && (
                    <>
                      <div className="search">
                        <Search />
                        <input
                          type="search"
                          aria-label="검사 결과 검색"
                          placeholder="오류명, 규칙 ID, 요소 검색"
                          value={filter}
                          onChange={(e) => {
                            setFilter(e.target.value);
                            if (selected) {
                              setSelected("");
                              void paint();
                            }
                          }}
                        />
                      </div>
                      {mode === "review" && (
                        <div className="note">
                          직접 확인 {checks.length}/{manual.length} · 자동 판정 보류 {scan.review.length}
                          건
                        </div>
                      )}
                      {empty && (
                        <div className="empty">
                          {filter ? (
                            <>
                              <span>일치하는 결과가 없습니다.</span>
                              <button type="button" onClick={() => setFilter("")}>
                                검색 초기화
                              </button>
                            </>
                          ) : mode === "issues" ? (
                            <>
                              <CircleCheck />
                              <strong>감지된 자동 오류가 없습니다.</strong>
                              <button type="button" onClick={() => switchMode("review")}>
                                수동 검토하기
                              </button>
                            </>
                          ) : (
                            "해당 규칙이 없습니다."
                          )}
                        </div>
                      )}
                      {mode === "review" &&
                        manualRows.map(([id, title, help]) => (
                          <label key={id} className="check">
                            <input
                              type="checkbox"
                              checked={checks.includes(id)}
                              onChange={(e) =>
                                setChecks(
                                  e.target.checked ? [...checks, id] : checks.filter((v) => v !== id),
                                )
                              }
                            />
                            <span>
                              <strong>{title}</strong>
                              <small>{help}</small>
                            </span>
                          </label>
                        ))}
                      {mode === "passes"
                        ? pass.map((p) => (
                            <div key={p.rule} className="pass">
                              <CircleCheck />
                              <span>
                                {p.title}
                                <small>{p.rule}</small>
                              </span>
                            </div>
                          ))
                        : items.map((item) => {
                            const active = selected === key(item),
                              guide = advice[item.rule];
                            return (
                              <article className={`issue${active ? " active" : ""}`} key={key(item)}>
                                <button
                                  type="button"
                                  className="issueTitle"
                                  aria-expanded={active}
                                  onClick={() => toggle(item)}
                                >
                                  <span
                                    className={`tag ${mode === "review" ? "moderate" : item.impact}`}
                                  >
                                    {mode === "review" ? "보류" : severity[item.impact]}
                                  </span>
                                  <span>
                                    <strong>{item.title}</strong>
                                    <small>
                                      {item.rule} <span>·</span> {item.target}
                                    </small>
                                  </span>
                                  <ChevronDown />
                                </button>
                                {active && (
                                  <div className="advice">
                                    {item.ratio && <strong>측정 대비 {item.ratio}</strong>}
                                    <p>
                                      {mode === "review"
                                        ? "자동 판정이 어려워 직접 확인이 필요합니다. "
                                        : ""}
                                      {guide?.[1] || item.help}
                                    </p>
                                    {guide && <code>{guide[2]}</code>}
                                    <div className="row">
                                      <button
                                        type="button"
                                        className="plain"
                                        disabled={item.slot < 0}
                                        onClick={() => {
                                          toggle(item, true);
                                          if (!extension)
                                            view.current?.scrollIntoView({ block: "center" });
                                        }}
                                      >
                                        <LocateFixed />
                                        위치 보기
                                      </button>
                                      <a href={item.url} target="_blank" rel="noreferrer">
                                        규칙 설명 ↗
                                      </a>
                                      {!extension &&
                                        mode === "issues" &&
                                        repairs.includes(item.rule) && (
                                          <button
                                            type="button"
                                            className="fix"
                                            onClick={() =>
                                              sample([...new Set([...fixed, item.rule])], true)
                                            }
                                          >
                                            <Check />
                                            예제 수정
                                          </button>
                                        )}
                                    </div>
                                  </div>
                                )}
                              </article>
                            );
                          })}
                    </>
                  )
                )}
              </section>
            </div>
          </>
        )}

        <footer>
          <ShieldCheck />
          검사는 브라우저 안에서 실행됩니다. 자동 검사만으로 접근성 준수를 보장할 수 없습니다.
          {!!scan?.frames && ` 하위 프레임 ${scan.frames}개는 제외됩니다.`}
        </footer>
      </main>
      <dialog ref={dialogRef} aria-labelledby="modalTitle">
        <div className="row">
          <h2 id="modalTitle">{dialogTitles[dialog]}</h2>
          <button
            type="button"
            className="plain"
            aria-label="닫기"
            onClick={() => dialogRef.current?.close()}
          >
            <X />
          </button>
        </div>
        {dialog === "guide" ? (
          <>
            <h3>
              <Accessibility />
              검사 범위
            </h3>
            <p>
              {extension
                ? "확장 아이콘을 누른 탭에서 검사 시작을 선택하세요. 브라우저 설정과 일부 보호된 페이지는 검사할 수 없습니다."
                : "이 데모는 예제 숙소 상세 화면을 실제로 검사합니다. 수정 전·후를 바꾸거나 오류별로 예제 수정을 눌러 보세요. 다른 사이트는 Chrome 확장 프로그램에서 검사할 수 있습니다."}
            </p>
            <h3>
              <Keyboard />
              키보드 검토
            </h3>
            <p>
              포커스 순서는 현재 문서에서 이동 가능한 요소를 번호로 표시합니다. Tab으로 직접 확인하고
              수동 검토에 기록하세요. 재검사하면 체크가 초기화됩니다.{" "}
              {extension ? "페이지에서 Esc를 누르면 강조 표시가 사라집니다." : ""}
            </p>
            <h3>
              <GitCompare />
              결과 비교
            </h3>
            <p>
              첫 검사와 최근 검사에서 규칙과 선택자가 일치하는지 비교합니다. 요소를 삭제하거나 경로를
              바꾸면 같은 오류도 다른 항목으로 보일 수 있습니다. 하위 프레임과 닫힌 Shadow DOM은 검사
              범위에서 제외됩니다.
            </p>
          </>
        ) : dialog === "export" ? (
          <>
            <p>
              현재 결과와 비교 내역, 수동 체크 기록을 저장합니다. 페이지 제목과 주소 경로, 선택자에
              개인정보가 있는지 공유 전에 확인하세요.
            </p>
            <button className="download" type="button" onClick={() => download("html")}>
              <FileText />
              HTML 보고서
              <Download />
            </button>
            <button className="download" type="button" onClick={() => download("json")}>
              <FileJson />
              JSON 데이터
              <Download />
            </button>
          </>
        ) : (
          base &&
          scan &&
          diff && (
            <>
              <div className="compare">
                기준 {base.issues.length}건 <ArrowRight /> 현재 {scan.issues.length}건
              </div>
              {(
                [
                  ["해소", diff.resolved],
                  ["신규", diff.added],
                  ["유지", diff.remaining],
                  ["판정 보류로 전환", diff.uncertain],
                ] as const
              ).map(([name, rows]) => (
                <div key={name}>
                  <h3>
                    {name} {rows.length}건
                  </h3>
                  {rows.map((f) => (
                    <p key={key(f)}>
                      {f.title} · {f.target}
                    </p>
                  ))}
                </div>
              ))}
              <p>
                같은 규칙과 선택자가 더 이상 감지되지 않으면 해소로 분류합니다. 요소 삭제와 경로 변경도
                포함될 수 있습니다.
              </p>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  setBase(scan);
                  setStatus("현재 결과를 기준으로 저장했습니다.");
                  dialogRef.current?.close();
                }}
              >
                현재 결과를 비교 기준으로 지정
              </button>
            </>
          )
        )}
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root") as HTMLElement).render(<App />);
