// 하루얼마 — 화면
import * as P from "./plan.js?v=6";
import { load, save, uid, exportJSON, importJSON, sampleState, defaultState } from "./store.js?v=6";
import * as TDL from "./tdl.js?v=6";

let state = load();
let undoSnap = null;
/** $TDL(가계부)과 연동 중인가. 연동되면 잔액·예정·내역은 모두 $TDL 것이다 */
let linked = false;
let remote = null;
const MONEY = "../money/";
const ACCT_KEY = "haru-eolma:account";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $("#app");
const sheet = $("#sheet");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const won = P.won;
/** 숫자가 아니면 NaN원 대신 가로줄. 모듈이 엇갈려 받아 온 자료가 비어도 티가 나게 */
const money = (n) => (Number.isFinite(n) ? won(n) : "—");
const signed = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + won(Math.abs(n));
const WD = "일월화수목금토";
const today = () => P.todayISO();

/* ---------- 날짜 글자 ---------- */
function fmtDate(s, withWd = true) {
  const d = P.parseISO(s);
  return `${d.getMonth() + 1}월 ${d.getDate()}일${withWd ? ` (${WD[d.getDay()]})` : ""}`;
}
const fmtShort = (s) => { const d = P.parseISO(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
function rel(s, t = today()) {
  const n = P.diffDays(t, s);
  if (n === 0) return "오늘";
  if (n === 1) return "내일";
  if (n === 2) return "모레";
  if (n === -1) return "어제";
  return n > 0 ? `${n}일 뒤` : `${-n}일 지남`;
}
const repeatLabel = (r) => ({ weekly: "매주", monthly: "매월" })[r] || "한 번";
const ym = (s) => s.slice(0, 7);
const ymLabel = (m) => `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`;

/* ---------- 상태 바꾸기 ---------- */
// 연동 중이면 설정(남겨둘 돈·단위·기간·테마)만 이 브라우저에 남기고,
// 잔액·예정·내역은 $TDL 에서 다시 받아 온다.
function persist() {
  if (!linked) return save(state);
  const { buffer, unit, period, theme, useAccounts } = state;
  return save({ ...load(), buffer, unit, period, theme, useAccounts });
}

/** 연동 중일 때 $TDL 자료를 다시 받아 화면 상태를 맞춘다 */
async function refresh() {
  const local = load();
  remote = await TDL.pull(today(), local.useAccounts);
  state = { ...local, balance: remote.balance, scheduled: remote.scheduled, entries: remote.entries,
    balanceSetAt: local.balanceSetAt || new Date().toISOString() };
}

/**
 * fn: 화면에 먼저 비추는 (낙관적) 변경
 * tdl: 연동 중일 때 $TDL 에 실제로 쓰는 일. 끝나면 다시 받아 와 덮어쓴다
 */
function commit(fn, msg, { undo = false, tdl = null } = {}) {
  const before = JSON.stringify(state);
  fn(state);
  if (!persist()) toast("저장하지 못했습니다. 브라우저 저장 공간을 확인해 주십시오.");
  const canUndo = undo && !(linked && tdl);
  undoSnap = canUndo ? before : null;
  render();
  if (msg) toast(msg, canUndo);
  if (linked && tdl) void push(tdl);
}

/** $TDL 에 쓰고 다시 받아 온다. 실패하면 $TDL 쪽이 옳으니 그대로 되돌아간다 */
async function push(tdl) {
  try {
    await tdl();
  } catch (e) {
    toast(`$TDL에 저장하지 못했어요${e?.message ? ` (${e.message})` : ""}`);
  }
  try { await refresh(); render(); } catch { /* 다음 새로고침에서 맞춰진다 */ }
}

function toast(msg, withUndo = false) {
  const box = $("#toasts");
  box.replaceChildren();
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<span>${esc(msg)}</span>${withUndo ? `<button type="button">되돌리기</button>` : ""}`;
  box.append(el);
  const snap = undoSnap;
  el.querySelector("button")?.addEventListener("click", () => {
    if (!snap) return;
    state = JSON.parse(snap);
    save(state);
    render();
    el.remove();
    toast("되돌렸습니다");
  });
  setTimeout(() => el.classList.add("out"), withUndo ? 5000 : 2600);
  setTimeout(() => el.remove(), withUndo ? 5400 : 3000);
}

function applyTheme() {
  const t = state.theme;
  if (t === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}

/* ---------- 주소 ---------- */
function route() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, q = ""] = raw.split("?");
  return { path, q: new URLSearchParams(q) };
}
const go = (h) => { location.hash = h; };

/* ---------- 틀 ---------- */
const TABS = [
  ["/", "오늘", '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'],
  ["/schedule", "예정", '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'],
  ["/history", "내역", '<path d="M5 6h14M5 12h14M5 18h9"/>'],
  ["/settings", "설정", '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M4.2 7.5l2 1.2M17.8 15.3l2 1.2M4.2 16.5l2-1.2M17.8 8.7l2-1.2"/>'],
];

function render() {
  applyTheme();
  const { path, q } = route();
  const setup = !state.balanceSetAt;
  const view = setup && path === "/" ? viewSetup()
    : path === "/schedule" ? viewSchedule()
    : path === "/history" ? viewHistory(q)
    : path === "/settings" ? viewSettings()
    : viewHome();
  app.innerHTML = `
    <header class="top">
      <span class="lead"><a class="home-link" href="/" title="meiro.kr 처음으로">← MEIRO</a><a class="brand" href="#/"><b aria-hidden="true">₩</b>하루얼마</a></span>
      ${setup ? "" : linked
        ? `<a class="btn ghost sm" href="${MONEY}#/accounts">잔액 ${won(state.balance)}</a>`
        : `<button class="btn ghost sm" type="button" data-act="balance">잔액 ${won(state.balance)}</button>`}
    </header>
    <main class="wrap">${linked ? `<p class="linked-bar">$TDL 가계부와 연동 중 · 잔액과 내역은 <a href="${MONEY}">가계부</a>에서 가져옵니다</p>` : ""}${view}</main>
    ${setup ? "" : `<button class="fab" type="button" data-act="add-spend" aria-label="지출 적기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>`}
    <nav class="tabbar" aria-label="메뉴">
      ${TABS.map(([h, label, icon]) => `<a href="#${h}" class="${path === h ? "on" : ""}" ${path === h ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><span>${label}</span></a>`).join("")}
    </nav>`;
  bind(path);
}

/* ---------- 처음 화면 ---------- */
function viewSetup() {
  const t = today();
  const pay = P.addMonths(t.slice(0, 8) + "25", t.slice(8) >= "25" ? 1 : 0, 25);
  return `
  <section class="card intro">
    <h1>하루에 얼마 써도 됩니까?</h1>
    <p class="muted">지금 잔액과 앞으로 들어오고 나갈 돈을 적으면, 다음 수입이 들어오기 전까지 <b>매일 쓸 수 있는 돈</b>을 계산해 드립니다. 적은 내용은 이 브라우저에만 저장됩니다.</p>
  </section>
  <form class="card form setup" id="setup-form" novalidate>
    <div class="step"><span class="num">1</span><div>
      <label for="s-bal">지금 통장 잔액</label>
      ${amountInput("s-bal", "", "예: 820,000 또는 82만", true)}
      <p class="hint">생활비로 쓰는 통장들의 잔액을 합쳐서 적어 주십시오.</p>
    </div></div>
    <div class="step"><span class="num">2</span><div>
      <label>다음에 들어올 돈 <span class="opt">선택</span></label>
      <div class="row3">
        <input id="s-inc-name" type="text" value="월급" maxlength="30" aria-label="이름">
        ${amountInput("s-inc", "", "금액")}
        <input id="s-inc-date" type="date" value="${pay}" aria-label="날짜">
      </div>
      <label class="check"><input type="checkbox" id="s-inc-rep" checked> 매달 같은 날 들어옵니다</label>
    </div></div>
    <div class="step"><span class="num">3</span><div>
      <label>그 전에 꼭 나갈 돈 <span class="opt">선택</span></label>
      <div id="s-outs"></div>
      <button type="button" class="btn ghost sm" data-act="setup-add-out">+ 한 줄 더</button>
      <p class="hint">카드값, 월세, 통신비, 적금처럼 날짜가 정해진 돈입니다.</p>
    </div></div>
    <div class="step"><span class="num">4</span><div>
      <label for="s-buf">늘 남겨둘 돈 <span class="opt">선택</span></label>
      ${amountInput("s-buf", "", "예: 10만")}
      <p class="hint">잔액이 이 금액 아래로 내려가지 않게 계산합니다.</p>
    </div></div>
    <button class="btn primary block" type="submit">계산 시작</button>
    <div class="setup-more">
      <button type="button" class="btn ghost sm" data-act="sample">예시로 둘러보기</button>
      <button type="button" class="btn ghost sm" data-act="import">백업 파일 가져오기</button>
    </div>
  </form>`;
}

function setupOutRow() {
  const div = document.createElement("div");
  div.className = "row3 out-row";
  div.innerHTML = `<input type="text" placeholder="카드값" maxlength="30" aria-label="이름" class="o-name">
    ${amountInput("", "", "금액", false, "o-amt")}
    <input type="date" value="${P.addDays(today(), 7)}" aria-label="날짜" class="o-date">`;
  return div;
}

/* ---------- 오늘 ---------- */
function viewHome() {
  const t = today();
  const r = P.computePlan(state, t, state.unit);
  const over = r.todayLeft < 0;
  const pct = r.daily > 0 ? Math.min(100, (r.todaySpent / r.daily) * 100) : r.todaySpent > 0 ? 100 : 0;
  const ups = P.upcoming(state, t, Math.max(31, r.days + 7));
  const todays = state.entries.filter((e) => e.date === t).sort((a, b) => (b.created || 0) - (a.created || 0));
  const avg = r.days ? Math.max(0, P.floorTo(r.free / r.days, state.unit)) : 0;

  const hero = `
  <section class="card hero ${over ? "over" : ""} ${r.daily === 0 ? "zero" : ""}">
    <p class="eyebrow">${over ? "오늘 계획보다 더 썼습니다" : "오늘 더 쓸 수 있는 돈"}</p>
    <p class="big" data-testid="today-left">${over ? "−" + won(-r.todayLeft) : won(r.todayLeft)}</p>
    <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><span style="width:${pct}%"></span></div>
    <p class="sub">하루 <b>${won(r.daily)}</b> 중 ${won(r.todaySpent)} 썼습니다</p>
    <div class="hero-foot">
      <span class="chip">${fmtDate(r.end)}까지 · ${r.days}일</span>
      ${r.tomorrowDaily === null ? `<span class="muted">오늘이 기간 마지막 날입니다</span>`
        : over ? `<span class="muted">내일부터 하루 <b>${won(r.tomorrowDaily)}</b>로 줄어듭니다</span>`
        : r.todaySpent > 0 ? `<span class="muted">오늘 더 안 쓰면 내일부터 하루 <b>${won(r.tomorrowDaily)}</b></span>` : ""}
    </div>
  </section>`;

  const shortfall = r.shortfall ? `
  <section class="card warn">
    <h3>${fmtDate(r.shortfall.date, false)}에 ${won(r.shortfall.amount)} 모자랍니다</h3>
    <p>하루도 쓰지 않아도 나갈 돈을 감당하기 어렵습니다. 들어올 돈을 추가하거나, 나갈 돈의 날짜·금액이나 남겨둘 돈(${won(r.buffer)})을 조정해 보십시오.</p>
    <div class="btns"><a class="btn outline sm" href="#/schedule">예정 고치기</a><button class="btn ghost sm" type="button" data-act="buffer">남겨둘 돈 고치기</button></div>
  </section>` : "";

  const overdue = r.overdue.length ? `
  <section class="card attn">
    <div class="section-head"><h3>확인할 예정 ${r.overdue.length}건</h3></div>
    <p class="muted small">날짜가 지났습니다. 실제로 오갔는지 확인하면 잔액에 반영됩니다. 확인 전까지는 오늘 오가는 것으로 계산합니다.</p>
    <ul class="list">${r.overdue.map((it) => schedRow(it, it.date, true)).join("")}</ul>
  </section>` : "";

  const segs = r.segments.length > 1 ? `
  <section class="card">
    <div class="section-head"><h3>날짜별 하루 금액</h3></div>
    <p class="muted small">돈이 오가는 날짜 때문에 구간마다 쓸 수 있는 금액이 다릅니다.</p>
    <ol class="segs">${r.segments.map((s, i) => `
      <li class="${i === 0 ? "now" : ""}">
        <div><b>${s.from === t ? "오늘" : fmtShort(s.from)} ~ ${fmtShort(s.to)}</b> <span class="muted">· ${s.days}일</span>
        ${s.reason ? `<p class="muted small">${s.reason.kind === "out" ? `${fmtShort(s.to)} ${s.reason.names.map(esc).join(", ")} 나가는 날까지` : `${fmtShort(P.addDays(s.to, 1))} ${s.reason.names.map(esc).join(", ")} 들어오기 전까지`}</p>` : ""}</div>
        <span class="amt">하루 ${won(s.daily)}</span>
      </li>`).join("")}</ol>
  </section>` : "";

  const calc = `
  <section class="card">
    <div class="section-head"><h3>이렇게 계산했습니다</h3></div>
    <dl class="calc">
      <div><dt>지금 잔액 ${linked && skippedAccounts().length ? `<span class="muted small">(${skippedAccounts().map((a) => esc(a.name)).join(", ")} 뺌)</span>` : ""}</dt><dd>${won(r.balance)} ${linked
        ? `<a class="link" href="${MONEY}#/accounts">계좌 보기</a>`
        : `<button class="link" type="button" data-act="balance">고치기</button>`}</dd></div>
      ${r.todaySpent ? `<div><dt>+ 오늘 쓴 돈 <span class="muted small">(오늘 몫에서 따로 뺍니다)</span></dt><dd>${won(r.todaySpent)}</dd></div>` : ""}
      <div class="plus"><dt>+ 들어올 돈 <span class="muted small">${r.events.filter((e) => e.type === "in").length}건</span></dt><dd>${won(r.totalIn)}</dd></div>
      <div class="minus"><dt>− 나갈 돈 <span class="muted small">${r.events.filter((e) => e.type === "out").length}건</span></dt><dd>${won(r.totalOut)}</dd></div>
      <div class="minus"><dt>− 남겨둘 돈</dt><dd>${won(r.buffer)} <button class="link" type="button" data-act="buffer">고치기</button></dd></div>
      <div class="total"><dt>기간 동안 쓸 수 있는 돈</dt><dd>${won(Math.max(0, r.free))}</dd></div>
      <div class="total"><dt>÷ ${r.days}일</dt><dd>하루 평균 ${won(avg)}</dd></div>
    </dl>
    ${r.segments.length > 1 && avg !== r.daily ? `<p class="muted small">돈이 오가는 날짜를 고려해 지금은 하루 ${won(r.daily)}로 계산했습니다.</p>` : ""}
    <p class="muted small">${periodText(r)}</p>
  </section>`;

  const chart = r.days > 1 ? `
  <section class="card">
    <div class="section-head"><h3>예상 잔액</h3><span class="muted small" id="chart-read">하루 금액대로 쓰면</span></div>
    ${chartSVG(r)}
    <div class="legend"><span><i class="ln"></i>예상 잔액</span>${r.buffer ? `<span><i class="ln dash"></i>남겨둘 돈</span>` : ""}<span><i class="dot in"></i>들어옴</span><span><i class="dot out"></i>나감</span></div>
  </section>` : "";

  const inPeriod = ups.filter((u) => u.orig >= t && u.date <= r.end);
  const after = ups.filter((u) => u.orig > r.end).slice(0, 4);
  const upcomingCard = `
  <section class="card">
    <div class="section-head"><h3>다가올 예정</h3><a class="btn ghost sm" href="#/schedule">관리</a></div>
    ${inPeriod.length ? `<ul class="list">${inPeriod.map((u) => schedRow(u.item, u.orig, u.orig <= t)).join("")}</ul>` : `<p class="empty">기간 안에 예정된 돈이 없습니다.</p>`}
    ${after.length ? `<p class="list-label">기간 다음</p><ul class="list dim">${after.map((u) => schedRow(u.item, u.orig, false)).join("")}</ul>` : ""}
    ${linked ? `<p class="muted small">예정은 가계부의 <a href="${MONEY}#/budget?to=fixed">고정 수입·지출</a>과 ‘예정’으로 적어 둔 내역에서 옵니다.</p>`
      : `<div class="btns"><button class="btn outline sm" type="button" data-act="add-sched" data-type="in">+ 들어올 돈</button><button class="btn outline sm" type="button" data-act="add-sched" data-type="out">+ 나갈 돈</button></div>`}
  </section>`;

  const todayCard = `
  <section class="card">
    <div class="section-head"><h3>오늘 쓴 돈</h3><a class="btn ghost sm" href="#/history">전체 내역</a></div>
    ${todays.length ? `<ul class="list">${todays.map(entryRow).join("")}</ul>` : `<p class="empty">아직 없습니다. 쓸 때마다 + 버튼으로 적어 주십시오.</p>`}
  </section>`;

  return hero + shortfall + overdue + segs + upcomingCard + chart + calc + todayCard;
}

function periodText(r) {
  const p = state.period;
  if (p.mode === "month") return `기간: 이번 달 말일까지 · 설정에서 바꿀 수 있어요`;
  if (p.mode === "date") return `기간: 직접 정한 날(${fmtDate(r.end, false)})까지 · 설정에서 바꿀 수 있어요`;
  return r.income ? `기간: 다음 ‘${esc(r.income.name)}’ 들어오기 전날까지 · 설정에서 바꿀 수 있어요` : `기간: 들어올 돈이 없어서 이번 달 말일까지`;
}

function schedRow(item, date, due) {
  const inn = item.type === "in";
  const rec = String(item.id).startsWith(TDL.REC);
  const open = linked
    ? `href="${MONEY}#${rec ? "/budget?to=fixed" : "/list"}" class="row-main"`
    : `type="button" class="row-main" data-act="edit-sched" data-id="${esc(item.id)}"`;
  return `<li class="sched ${inn ? "in" : "out"}">
    <${linked ? "a" : "button"} ${open}>
      <span class="when"><b>${fmtShort(date)}</b><small>${rel(date)}</small></span>
      <span class="what"><span class="name">${esc(item.name)}</span><small class="muted">${repeatLabel(item.repeat)}</small></span>
      <span class="amt">${inn ? "+" : "−"}${won(item.amount)}</span>
    </${linked ? "a" : "button"}>
    ${due ? `<button type="button" class="btn primary sm" data-act="confirm" data-id="${esc(item.id)}">${inn ? "들어왔습니다" : "나갔습니다"}</button>` : ""}
  </li>`;
}

const ENTRY_LABEL = { spend: "지출", income: "들어온 돈", "sched-in": "예정 수입", "sched-out": "예정 지출", adjust: "잔액 맞춤" };
function entryRow(e) {
  const d = P.entryDelta(e);
  return `<li class="entry ${e.type}">
    <button type="button" class="row-main" data-act="edit-entry" data-id="${esc(e.id)}">
      <span class="what"><span class="name">${esc(e.memo || ENTRY_LABEL[e.type])}</span><small class="muted">${ENTRY_LABEL[e.type]}</small></span>
      <span class="amt ${d > 0 ? "plus" : ""}">${signed(d)}</span>
    </button>
  </li>`;
}

/* ---------- 그래프 ---------- */
function chartSVG(r) {
  const W = 360, H = 150, L = 3, R = 3, T = 10, B = 20;
  const pts = r.projection;
  const vals = pts.map((p) => p.balance).concat([r.buffer, 0, r.B0]);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi === lo) hi = lo + 1;
  const pad = (hi - lo) * 0.08;
  lo -= lo < 0 ? pad : 0; hi += pad;
  const x = (i) => L + (i / Math.max(1, pts.length - 1)) * (W - L - R);
  const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.balance).toFixed(1)}`).join("");
  const area = `${line}L${x(pts.length - 1).toFixed(1)},${y(Math.max(lo, 0)).toFixed(1)}L${x(0).toFixed(1)},${y(Math.max(lo, 0)).toFixed(1)}Z`;
  const marks = pts.map((p, i) => [
    p.in ? `<circle class="mk in" cx="${x(i)}" cy="${y(p.balance)}" r="4"/>` : "",
    p.out ? `<circle class="mk out" cx="${x(i)}" cy="${y(p.balance)}" r="4"/>` : "",
  ].join("")).join("");
  const ticks = [0, Math.floor((pts.length - 1) / 2), pts.length - 1].filter((v, i, a) => a.indexOf(v) === i)
    .map((i) => `<text x="${x(i)}" y="${H - 4}" text-anchor="${i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"}">${fmtShort(pts[i].date)}</text>`).join("");
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${fmtShort(pts[0].date)}부터 ${fmtShort(pts.at(-1).date)}까지 예상 잔액. 마지막 날 ${won(pts.at(-1).balance)}">
    ${lo < 0 ? `<line class="zero" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>` : ""}
    ${r.buffer ? `<line class="buf" x1="${L}" x2="${W - R}" y1="${y(r.buffer)}" y2="${y(r.buffer)}"/>` : ""}
    <path class="area" d="${area}"/><path class="line" d="${line}"/>
    ${marks}
    <line class="cursor" x1="0" x2="0" y1="${T}" y2="${H - B}" hidden/>
    ${ticks}
  </svg>`;
}

function bindChart() {
  const svg = $(".chart");
  if (!svg) return;
  const r = P.computePlan(state, today(), state.unit);
  const pts = r.projection;
  const read = $("#chart-read");
  const cur = $(".cursor", svg);
  const show = (ev) => {
    const box = svg.getBoundingClientRect();
    const fx = (ev.clientX - box.left) / box.width;
    const i = Math.max(0, Math.min(pts.length - 1, Math.round(fx * (pts.length - 1))));
    const p = pts[i];
    const xx = 3 + (i / Math.max(1, pts.length - 1)) * 354;
    cur.setAttribute("x1", xx); cur.setAttribute("x2", xx); cur.hidden = false;
    const evs = r.events.filter((e) => e.date === p.date).map((e) => `${e.name} ${e.type === "in" ? "+" : "−"}${won(e.amount)}`);
    read.textContent = `${fmtShort(p.date)} · ${won(p.balance)}${evs.length ? ` (${evs.join(", ")})` : ""}`;
  };
  svg.addEventListener("pointermove", show);
  svg.addEventListener("pointerdown", show);
  svg.addEventListener("pointerleave", () => { cur.hidden = true; read.textContent = "하루 금액대로 쓰면"; });
}

/* ---------- 예정 ---------- */
function viewSchedule() {
  const t = today();
  const r = P.computePlan(state, t, state.unit);
  const list = (type) => state.scheduled.filter((s) => s.type === type).sort((a, b) => (a.date < b.date ? -1 : 1));
  const block = (type, title, hint) => {
    const xs = list(type);
    const monthly = xs.filter((s) => s.repeat === "monthly").reduce((a, s) => a + s.amount, 0);
    return `<section class="card">
      <div class="section-head"><h3>${title}</h3>${linked
        ? `<a class="btn outline sm" href="${MONEY}#/budget?to=fixed">가계부에서 관리</a>`
        : `<button class="btn outline sm" type="button" data-act="add-sched" data-type="${type}">+ 추가</button>`}</div>
      ${xs.length ? `<ul class="list">${xs.map((s) => schedRow(s, s.date, s.date <= t)).join("")}</ul>
        ${monthly ? `<p class="muted small sum-line">매월 반복 합계 ${won(monthly)}</p>` : ""}` : `<p class="empty">${hint}</p>`}
    </section>`;
  };
  return `
    <h2 class="page-title">예정</h2>
    <p class="muted page-sub">${fmtDate(r.end)}까지 들어올 돈 <b class="c-in">${won(r.totalIn)}</b>, 나갈 돈 <b class="c-out">${won(r.totalOut)}</b></p>
    ${block("in", "들어올 돈", "월급, 용돈, 환급처럼 들어올 돈을 적어 주십시오.")}
    ${block("out", "나갈 돈", "카드값, 월세, 통신비, 적금, 구독료처럼 날짜가 정해진 돈을 적어 주십시오.")}
    <p class="muted small center">${linked
      ? `날짜가 된 예정은 ‘들어왔어요·나갔어요’를 누르면 가계부 내역으로 적힙니다. 금액·날짜를 고치거나 새로 만드는 일은 <a href="${MONEY}#/budget?to=fixed">가계부</a>에서 합니다.`
      : "날짜가 된 예정은 ‘들어왔어요·나갔어요’를 누르면 잔액에 반영되고, 매월·매주 예정은 다음 날짜로 넘어갑니다."}</p>`;
}

/* ---------- 내역 ---------- */
function viewHistory(q) {
  const m = /^\d{4}-\d{2}$/.test(q.get("m") || "") ? q.get("m") : ym(today());
  const prev = ym(P.addMonths(m + "-01", -1)), next = ym(P.addMonths(m + "-01", 1));
  const sum = P.monthSummary(state.entries, m);
  const groups = P.groupByDate(state.entries.filter((e) => e.date.startsWith(m)));
  return `
    <div class="month-nav">
      <a class="btn ghost sm" href="#/history?m=${prev}" aria-label="지난달">‹</a>
      <h2>${ymLabel(m)}</h2>
      <a class="btn ghost sm" href="#/history?m=${next}" aria-label="다음 달">›</a>
    </div>
    <section class="card stats">
      <div><small>쓴 돈</small><b>${won(sum.spend)}</b></div>
      ${linked ? "" : `<div><small>예정 지출</small><b>${won(sum.fixedOut)}</b></div>`}
      <div><small>들어온 돈</small><b class="c-in">${won(sum.income)}</b></div>
    </section>
    ${groups.length ? groups.map((g) => `
      <section class="card day">
        <div class="section-head"><h3>${fmtDate(g.date)}</h3>${g.spent ? `<span class="muted small">지출 ${won(g.spent)}</span>` : ""}</div>
        <ul class="list">${g.items.map(entryRow).join("")}</ul>
      </section>`).join("") : `<section class="card"><p class="empty">이 달에는 적은 내역이 없습니다.</p></section>`}`;
}

/* ---------- 설정 ---------- */
function viewSettings() {
  const p = state.period;
  const ins = state.scheduled.filter((s) => s.type === "in");
  const auto = P.payIncome({ ...state, period: { ...p, incomeId: null } });
  return `
    <h2 class="page-title">설정</h2>
    <form class="card form" id="settings-form">
      <h3>계산 기간</h3>
      <label class="radio"><input type="radio" name="mode" value="payday" ${p.mode === "payday" ? "checked" : ""}> 다음 수입이 들어오기 전날까지</label>
      <div class="sub-field" ${p.mode === "payday" ? "" : "hidden"} data-for="payday">
        <label for="f-income">기준이 되는 수입</label>
        <select id="f-income">
          <option value="">자동 (${auto ? esc(auto.name) : "없음"})</option>
          ${ins.map((s) => `<option value="${esc(s.id)}" ${p.incomeId === s.id ? "selected" : ""}>${esc(s.name)} · ${won(s.amount)} · ${repeatLabel(s.repeat)}</option>`).join("")}
        </select>
      </div>
      <label class="radio"><input type="radio" name="mode" value="month" ${p.mode === "month" ? "checked" : ""}> 이번 달 말일까지</label>
      <label class="radio"><input type="radio" name="mode" value="date" ${p.mode === "date" ? "checked" : ""}> 정한 날까지</label>
      <div class="sub-field" ${p.mode === "date" ? "" : "hidden"} data-for="date">
        <input type="date" id="f-date" value="${p.date || P.monthEnd(today())}" min="${today()}" aria-label="마지막 날">
      </div>

      ${linked && accounts().length ? `
      <h3>잔액에 넣을 계좌</h3>
      <p class="hint">적금·예금·보증금처럼 당장 쓸 수 없는 통장은 빼 두십시오. 뺀 통장의 돈은 하루 금액 계산에 들어가지 않습니다.</p>
      <ul class="acct-pick">${accounts().map((a) => `<li><label class="check">
        <input type="checkbox" name="acct" value="${esc(a.id)}" ${a.counted ? "checked" : ""}>
        <span class="acct-name">${esc(a.name)}</span><span class="acct-bal">${money(a.balance)}</span>
      </label></li>`).join("")}</ul>` : ""}

      <h3>남겨둘 돈</h3>
      ${amountInput("f-buf", state.buffer ? state.buffer.toLocaleString("ko-KR") : "", "0")}
      <p class="hint">비상금처럼 쓰지 않을 돈입니다. 잔액이 이 아래로 내려가지 않게 계산합니다.</p>

      <h3>하루 금액 단위</h3>
      <select id="f-unit">
        ${[[1, "1원"], [10, "10원"], [100, "100원"], [1000, "1,000원"]].map(([v, l]) => `<option value="${v}" ${state.unit === v ? "selected" : ""}>${l} 단위로 내림</option>`).join("")}
      </select>

      <h3>화면</h3>
      <div class="seg" role="radiogroup" aria-label="테마">
        ${[["auto", "기기 설정"], ["light", "밝게"], ["dark", "어둡게"]].map(([v, l]) => `<label><input type="radio" name="theme" value="${v}" ${state.theme === v ? "checked" : ""}><span>${l}</span></label>`).join("")}
      </div>
      <button class="btn primary block" type="submit">저장</button>
    </form>

    ${linked ? `
    <section class="card">
      <h3>자료</h3>
      <p class="muted small">잔액·예정·내역은 <a href="${MONEY}">$TDL 가계부</a>에 있습니다. 여기서 적은 돈은 가계부 거래내역에 바로 적히고, 위 설정만 이 브라우저에 남습니다.</p>
      <div class="btns">
        <a class="btn outline sm" href="${MONEY}#/list">거래내역</a>
        <a class="btn outline sm" href="${MONEY}#/accounts">계좌·잔액</a>
        <a class="btn outline sm" href="${MONEY}#/budget?to=fixed">고정 수입·지출</a>
      </div>
      <div class="btns"><button class="btn outline sm" type="button" data-act="csv">내역 CSV</button></div>
    </section>
    <p class="muted small center">하루얼마 · $TDL 가계부와 연동 중</p>` : `
    <section class="card">
      <h3>자료</h3>
      <p class="muted small">모든 자료는 이 브라우저(localStorage)에만 있습니다. 브라우저 기록을 지우거나 다른 기기로 옮길 때는 백업 파일을 내려받아 두십시오.</p>
      <div class="btns">
        <button class="btn outline sm" type="button" data-act="export">백업 파일 내려받기</button>
        <button class="btn outline sm" type="button" data-act="import">백업 파일 가져오기</button>
        <button class="btn outline sm" type="button" data-act="csv">내역 CSV</button>
      </div>
      <div class="btns">
        <button class="btn ghost sm" type="button" data-act="sample">예시 자료로 바꾸기</button>
        <button class="btn ghost sm danger" type="button" data-act="reset">모두 지우기</button>
      </div>
    </section>
    <p class="muted small center">하루얼마 · 계산은 모두 브라우저 안에서 이루어집니다</p>`}`;
}

/* ---------- 입력 칸 ---------- */
function amountInput(id, value = "", placeholder = "", autofocus = false, cls = "") {
  return `<div class="amount-field">
    <input ${id ? `id="${id}"` : ""} class="${cls}" type="text" inputmode="numeric" autocomplete="off" data-amount value="${esc(value)}" placeholder="${esc(placeholder)}" ${autofocus ? "autofocus" : ""}>
    <span class="unit">원</span>
    <small class="amt-hint" aria-live="polite"></small>
  </div>`;
}
function readAmount(el) {
  return el ? P.parseAmount(el.value) : NaN;
}
function bindAmounts(root) {
  for (const el of $$("[data-amount]", root)) {
    const hint = el.parentElement.querySelector(".amt-hint");
    const upd = () => {
      const v = P.parseAmount(el.value);
      const plain = /^[\d,\s]*$/.test(el.value);
      hint.textContent = !el.value.trim() ? "" : Number.isNaN(v) ? "숫자로 적어 주십시오 (예: 12000, 3만5천)" : plain ? "" : `= ${won(v)}`;
      hint.classList.toggle("bad", !!el.value.trim() && Number.isNaN(v));
    };
    el.addEventListener("input", upd);
    el.addEventListener("blur", () => {
      const v = P.parseAmount(el.value);
      if (!Number.isNaN(v)) { el.value = v.toLocaleString("ko-KR"); upd(); }
    });
    upd();
  }
}

/* ---------- 시트(창) ---------- */
function openSheet(html, onReady) {
  sheet.innerHTML = `<div class="sheet-inner">${html}</div>`;
  if (!sheet.open) sheet.showModal();
  bindAmounts(sheet);
  $$("[data-close]", sheet).forEach((b) => b.addEventListener("click", () => sheet.close()));
  onReady?.(sheet);
  const first = $("[autofocus]", sheet);
  if (first) setTimeout(() => first.focus(), 30);
}
sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });

/* ---------- 연동 중 쓸 계좌 ---------- */
const accounts = () => remote?.accounts ?? [];
/** 돈이 실제로 오가는 통장 (적금·보증금은 빼고) */
const spendAccounts = () => { const on = accounts().filter((a) => a.counted); return on.length ? on : accounts(); };
/** 잔액에서 뺀 통장 (적금·보증금 등) */
const skippedAccounts = () => accounts().filter((a) => !a.counted && a.balance);
function currentAccount() {
  const xs = spendAccounts();
  let saved = null;
  try { saved = localStorage.getItem(ACCT_KEY); } catch { /* 저장 공간 막힘 */ }
  return xs.find((a) => String(a.id) === String(saved))?.id ?? xs[0]?.id ?? null;
}
function rememberAccount(id) {
  try { localStorage.setItem(ACCT_KEY, String(id)); } catch { /* 저장 공간 막힘 */ }
}
function accountField(id) {
  const xs = spendAccounts();
  if (!linked || xs.length < 2) return "";
  const cur = currentAccount();
  return `<label for="${id}">어느 계좌에서</label>
    <select id="${id}">${xs.map((a) => `<option value="${esc(a.id)}" ${String(a.id) === String(cur) ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select>`;
}
const readAccount = (id, root) => {
  const el = $(`#${id}`, root);
  const v = el ? el.value : currentAccount();
  if (el && v) rememberAccount(v);
  return v;
};

const SPEND_TAGS = ["식비", "카페", "교통", "장보기", "생활", "쇼핑", "문화", "선물"];

function entrySheet(entry, type = "spend") {
  const editing = !!entry;
  const e = entry || { type, amount: "", date: today(), memo: "" };
  const kind = e.type === "income" ? "income" : e.type === "spend" ? "spend" : e.type;
  const simple = kind === "spend" || kind === "income";
  openSheet(`
    <form class="form" id="entry-form" novalidate>
      <div class="sheet-head"><h3>${editing ? "내역 고치기" : "적기"}</h3><button type="button" class="x" data-close aria-label="닫기">×</button></div>
      ${simple ? `<div class="seg" role="radiogroup" aria-label="종류">
        <label><input type="radio" name="kind" value="spend" ${kind === "spend" ? "checked" : ""}><span>쓴 돈</span></label>
        <label><input type="radio" name="kind" value="income" ${kind === "income" ? "checked" : ""}><span>들어온 돈</span></label>
      </div>` : `<p class="pill">${ENTRY_LABEL[kind]}</p>`}
      <label for="e-amt">금액</label>
      ${amountInput("e-amt", e.amount ? Math.abs(e.amount).toLocaleString("ko-KR") : "", "예: 12,000 또는 1만2천", true)}
      ${kind === "adjust" ? `<p class="hint">${e.amount >= 0 ? "잔액을 늘린" : "잔액을 줄인"} 기록입니다. 지우면 잔액이 원래대로 돌아갑니다.</p>` : ""}
      <label for="e-memo">메모</label>
      <input id="e-memo" type="text" maxlength="40" value="${esc(e.memo)}" placeholder="어디에 썼습니까?">
      ${kind === "spend" ? `<div class="tags">${SPEND_TAGS.map((tg) => `<button type="button" class="tag" data-tag="${tg}">${tg}</button>`).join("")}</div>` : ""}
      <label for="e-date">날짜</label>
      <input id="e-date" type="date" value="${e.date}" max="${P.addDays(today(), 0)}">
      ${editing ? "" : accountField("e-acct")}
      <p class="hint" id="e-sign">저장하면 잔액에서 ${kind === "income" || kind === "sched-in" ? "더합니다" : kind === "adjust" ? (e.amount >= 0 ? "더합니다" : "뺍니다") : "뺍니다"}.</p>
      <div class="sheet-btns">
        ${editing ? `<button type="button" class="btn ghost danger" data-act="del-entry">지우기</button>` : ""}
        <button type="submit" class="btn primary">${editing ? "저장" : "적기"}</button>
      </div>
    </form>`, (root) => {
    const form = $("#entry-form", root);
    $$("[data-tag]", root).forEach((b) => b.addEventListener("click", () => { $("#e-memo", root).value = b.dataset.tag; }));
    $$('input[name="kind"]', root).forEach((r) => r.addEventListener("change", () => {
      const tags = $(".tags", root);
      if (tags) tags.hidden = r.value !== "spend" && r.checked;
      $("#e-sign", root).textContent = `저장하면 잔액에서 ${r.value === "income" ? "더합니다" : "뺍니다"}.`;
    }));
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const amt = readAmount($("#e-amt", root));
      if (!(amt > 0) && kind !== "adjust") return toast("금액을 적어 주십시오");
      if (kind === "adjust" && !amt) return toast("금액을 적어 주십시오");
      const date = P.isISO($("#e-date", root).value) ? $("#e-date", root).value : today();
      const k = simple ? ($('input[name="kind"]:checked', root)?.value || "spend") : kind;
      const memo = $("#e-memo", root).value.trim();
      const amount = kind === "adjust" ? Math.sign(e.amount || 1) * Math.abs(amt) : amt;
      const acct = editing ? null : readAccount("e-acct", root);
      sheet.close();
      const tdl = !linked ? null
        : editing ? () => TDL.editEntry(e.id, { type: k, amount, date, memo })
        : () => TDL.addEntry({ type: k, amount, date, memo }, acct);
      commit((s) => {
        if (editing) {
          const cur = s.entries.find((x) => x.id === e.id);
          if (!cur) return;
          s.balance -= P.entryDelta(cur);
          Object.assign(cur, { type: k, amount, date, memo });
          s.balance += P.entryDelta(cur);
        } else {
          const ne = { id: uid(), type: k, amount, date, memo, created: Date.now() };
          s.entries.push(ne);
          s.balance += P.entryDelta(ne);
        }
      }, editing ? "고쳤습니다" : k === "spend" ? `${won(amount)} 적었어요` : `${won(amount)} 들어온 돈으로 적었어요`, { tdl });
    });
    $('[data-act="del-entry"]', root)?.addEventListener("click", () => {
      sheet.close();
      commit((s) => {
        const cur = s.entries.find((x) => x.id === e.id);
        if (!cur) return;
        s.balance -= P.entryDelta(cur);
        s.entries = s.entries.filter((x) => x.id !== e.id);
      }, linked ? "가계부에서도 지웠습니다" : "지우고 잔액을 되돌렸습니다",
      { undo: true, tdl: linked ? () => TDL.removeEntry(e.id) : null });
    });
  });
}

const PRESETS = {
  in: ["월급", "용돈", "부수입", "환급", "이자"],
  out: ["카드값", "월세", "관리비", "통신비", "보험", "적금", "구독", "교통카드"],
};

function schedSheet(item, type = "out") {
  const editing = !!item;
  const it = item || { type, name: "", amount: "", date: P.addDays(today(), 7), repeat: "monthly" };
  openSheet(`
    <form class="form" id="sched-form" novalidate>
      <div class="sheet-head"><h3>${editing ? "예정 고치기" : it.type === "in" ? "들어올 돈 추가" : "나갈 돈 추가"}</h3><button type="button" class="x" data-close aria-label="닫기">×</button></div>
      <div class="seg" role="radiogroup" aria-label="종류">
        <label><input type="radio" name="stype" value="in" ${it.type === "in" ? "checked" : ""}><span>들어올 돈</span></label>
        <label><input type="radio" name="stype" value="out" ${it.type === "out" ? "checked" : ""}><span>나갈 돈</span></label>
      </div>
      <label for="d-name">이름</label>
      <input id="d-name" type="text" maxlength="30" value="${esc(it.name)}" placeholder="예: ${it.type === "in" ? "월급" : "카드값"}" ${editing ? "" : "autofocus"}>
      <div class="tags" id="d-tags"></div>
      <label for="d-amt">금액</label>
      ${amountInput("d-amt", it.amount ? it.amount.toLocaleString("ko-KR") : "", "예: 380,000 또는 38만")}
      <label for="d-date">${editing && it.repeat !== "none" ? "다음 날짜" : "날짜"}</label>
      <input id="d-date" type="date" value="${it.date}">
      <label for="d-rep">반복</label>
      <select id="d-rep">
        ${[["none", "한 번만"], ["monthly", "매월 같은 날"], ["weekly", "매주 같은 요일"]].map(([v, l]) => `<option value="${v}" ${it.repeat === v ? "selected" : ""}>${l}</option>`).join("")}
      </select>
      <label class="check" id="d-pay-wrap" ${it.type === "in" ? "" : "hidden"}><input type="checkbox" id="d-pay" ${editing && state.period.incomeId === it.id ? "checked" : ""}> 이 돈이 들어오기 전날까지를 계산 기간으로</label>
      <div class="sheet-btns">
        ${editing ? `<button type="button" class="btn ghost danger" data-act="del-sched">지우기</button>` : ""}
        <button type="submit" class="btn primary">${editing ? "저장" : "추가"}</button>
      </div>
    </form>`, (root) => {
    const tagsBox = $("#d-tags", root);
    const curType = () => $('input[name="stype"]:checked', root).value;
    const drawTags = () => {
      tagsBox.innerHTML = PRESETS[curType()].map((n) => `<button type="button" class="tag">${n}</button>`).join("");
      $$(".tag", tagsBox).forEach((b) => b.addEventListener("click", () => { $("#d-name", root).value = b.textContent; $("#d-amt", root).focus(); }));
      $("#d-pay-wrap", root).hidden = curType() !== "in";
    };
    drawTags();
    $$('input[name="stype"]', root).forEach((r) => r.addEventListener("change", drawTags));
    $("#sched-form", root).addEventListener("submit", (ev) => {
      ev.preventDefault();
      const amount = readAmount($("#d-amt", root));
      const date = $("#d-date", root).value;
      const t = curType();
      const name = $("#d-name", root).value.trim() || (t === "in" ? "들어올 돈" : "나갈 돈");
      const repeat = $("#d-rep", root).value;
      if (!(amount > 0)) return toast("금액을 적어 주십시오");
      if (!P.isISO(date)) return toast("날짜를 골라 주십시오");
      const pay = t === "in" && $("#d-pay", root).checked;
      sheet.close();
      commit((s) => {
        const data = { type: t, name, amount, date, repeat, day: repeat === "monthly" ? Number(date.slice(8)) : undefined };
        let id = it.id;
        if (editing) Object.assign(s.scheduled.find((x) => x.id === id) || {}, data);
        else { id = uid(); s.scheduled.push({ id, ...data }); }
        if (pay) { s.period.incomeId = id; s.period.mode = "payday"; }
        else if (s.period.incomeId === id) s.period.incomeId = null;
      }, editing ? "고쳤습니다" : `${name} 추가했어요`);
    });
    $('[data-act="del-sched"]', root)?.addEventListener("click", () => {
      sheet.close();
      commit((s) => {
        s.scheduled = s.scheduled.filter((x) => x.id !== it.id);
        if (s.period.incomeId === it.id) s.period.incomeId = null;
      }, `${it.name} 지웠어요`, { undo: true });
    });
  });
}

function confirmSheet(item) {
  const inn = item.type === "in";
  const t = today();
  const rep = item.repeat !== "none";
  const isRec = String(item.id).startsWith(TDL.REC);
  openSheet(`
    <form class="form" id="confirm-form" novalidate>
      <div class="sheet-head"><h3>${esc(item.name)} ${inn ? "들어왔습니까?" : "나갔습니까?"}</h3><button type="button" class="x" data-close aria-label="닫기">×</button></div>
      <p class="muted small">예정일 ${fmtDate(item.date)} · ${repeatLabel(item.repeat)}</p>
      <label for="c-amt">실제 금액</label>
      ${amountInput("c-amt", item.amount.toLocaleString("ko-KR"), "")}
      <p class="hint">카드값처럼 금액이 달라졌으면 고쳐 주십시오. 잔액에서 ${inn ? "더합니다" : "뺍니다"}.</p>
      <label for="c-date">날짜</label>
      <input id="c-date" type="date" value="${item.date > t ? t : item.date}" max="${t}">
      ${accountField("c-acct")}
      <div class="sheet-btns">
        ${linked && isRec ? "" : `<button type="button" class="btn ghost" data-act="skip">${linked ? "이 예정 지우기" : rep ? "이번엔 건너뛰기" : "없던 일로"}</button>`}
        <button type="submit" class="btn primary">${inn ? "들어왔습니다" : "나갔습니다"}</button>
      </div>
      ${rep ? `<p class="hint center">확인하면 다음 예정일(${fmtDate(P.nextDate(item, item.date), false)})로 넘어갑니다.</p>` : ""}
    </form>`, (root) => {
    $("#confirm-form", root).addEventListener("submit", (ev) => {
      ev.preventDefault();
      const amount = readAmount($("#c-amt", root));
      if (!(amount > 0)) return toast("금액을 적어 주십시오");
      const date = P.isISO($("#c-date", root).value) ? $("#c-date", root).value : t;
      const acct = readAccount("c-acct", root);
      sheet.close();
      const tdl = !linked ? null
        : isRec ? () => TDL.logRecurring(item, { amount, date }, acct)
        : () => TDL.confirmPlanned(item.id, { amount, date, income: inn });
      commit((s) => {
        const cur = s.scheduled.find((x) => x.id === item.id);
        if (!cur) return;
        const e = { id: uid(), type: inn ? "sched-in" : "sched-out", amount, date, memo: cur.name, created: Date.now() };
        s.entries.push(e);
        s.balance += P.entryDelta(e);
        advance(s, cur);
      }, `${item.name} ${inn ? "+" : "−"}${won(amount)} 반영했어요`, { undo: true, tdl });
    });
    $('[data-act="skip"]', root)?.addEventListener("click", () => {
      sheet.close();
      commit((s) => {
        const cur = s.scheduled.find((x) => x.id === item.id);
        if (cur) advance(s, cur);
      }, linked ? `${item.name} 예정을 지웠어요` : rep ? "이번 회차를 건너뛰었습니다" : `${item.name} 지웠어요`,
      { undo: true, tdl: linked ? () => TDL.removeEntry(item.id) : null });
    });
  });
}

function advance(s, cur) {
  if (cur.repeat === "none") {
    s.scheduled = s.scheduled.filter((x) => x.id !== cur.id);
    if (s.period.incomeId === cur.id) s.period.incomeId = null;
  } else cur.date = P.nextDate(cur, cur.date);
}

function balanceSheet() {
  openSheet(`
    <form class="form" id="bal-form" novalidate>
      <div class="sheet-head"><h3>지금 잔액</h3><button type="button" class="x" data-close aria-label="닫기">×</button></div>
      <p class="muted small">은행 앱에 보이는 잔액을 그대로 적어 주십시오. 차이는 ‘잔액 맞춤’으로 내역에 남습니다.</p>
      ${amountInput("b-amt", state.balance.toLocaleString("ko-KR"), "", true)}
      <div class="sheet-btns"><button type="submit" class="btn primary">저장</button></div>
    </form>`, (root) => {
    const inp = $("#b-amt", root);
    inp.select?.();
    $("#bal-form", root).addEventListener("submit", (ev) => {
      ev.preventDefault();
      const v = readAmount(inp);
      if (Number.isNaN(v)) return toast("금액을 적어 주십시오");
      sheet.close();
      const diff = v - state.balance;
      if (!diff) return;
      commit((s) => {
        s.entries.push({ id: uid(), type: "adjust", amount: diff, date: today(), memo: "잔액 맞춤", created: Date.now() });
        s.balance = v;
        s.balanceSetAt = new Date().toISOString();
      }, `잔액을 ${won(v)}으로 맞췄어요`, { undo: true });
    });
  });
}

function bufferSheet() {
  openSheet(`
    <form class="form" id="buf-form" novalidate>
      <div class="sheet-head"><h3>늘 남겨둘 돈</h3><button type="button" class="x" data-close aria-label="닫기">×</button></div>
      <p class="muted small">비상금처럼 쓰지 않을 돈입니다. 잔액이 이 아래로 내려가지 않게 하루 금액을 계산합니다.</p>
      ${amountInput("u-amt", state.buffer ? state.buffer.toLocaleString("ko-KR") : "", "0", true)}
      <div class="sheet-btns"><button type="submit" class="btn primary">저장</button></div>
    </form>`, (root) => {
    $("#buf-form", root).addEventListener("submit", (ev) => {
      ev.preventDefault();
      const raw = $("#u-amt", root).value.trim();
      const v = raw ? readAmount($("#u-amt", root)) : 0;
      if (Number.isNaN(v) || v < 0) return toast("금액을 적어 주십시오");
      sheet.close();
      commit((s) => { s.buffer = v; }, `남겨둘 돈 ${won(v)}`);
    });
  });
}

/* ---------- 파일 ---------- */
function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function pickImport() {
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = ".json,application/json";
  inp.addEventListener("change", async () => {
    const f = inp.files?.[0];
    if (!f) return;
    try {
      const next = importJSON(await f.text());
      if (state.balanceSetAt && !confirm("지금 자료를 가져온 파일로 바꾸시겠습니까? 지금 자료는 사라집니다.")) return;
      commit((s) => { Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, next); }, "가져왔습니다", { undo: true });
      go("#/");
    } catch (e) {
      toast(e?.message?.includes("하루얼마") ? e.message : "파일을 읽지 못했습니다");
    }
  });
  inp.click();
}
function csv() {
  const rows = [["날짜", "종류", "메모", "금액(잔액 변화)"]];
  for (const e of [...state.entries].sort((a, b) => (a.date < b.date ? -1 : 1))) rows.push([e.date, ENTRY_LABEL[e.type], e.memo, P.entryDelta(e)]);
  const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  download(`하루얼마-내역-${today()}.csv`, "﻿" + rows.map((r) => r.map(q).join(",")).join("\n"), "text/csv");
}

/* ---------- 이벤트 연결 ---------- */
function bind(path) {
  bindAmounts(app);
  if (path === "/" || path === "") bindChart();

  app.onclick = (ev) => {
    const b = ev.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    // 연동 중엔 장부가 $TDL 것이므로 통째로 바꾸는 일은 하지 않는다
    if (linked && ["balance", "sample", "import", "reset", "add-sched", "edit-sched"].includes(act)) {
      return toast("연동 중에는 가계부에서 고쳐 주십시오");
    }
    const findS = () => state.scheduled.find((x) => x.id === b.dataset.id);
    if (act === "add-spend") entrySheet(null, "spend");
    else if (act === "balance") balanceSheet();
    else if (act === "buffer") bufferSheet();
    else if (act === "add-sched") schedSheet(null, b.dataset.type);
    else if (act === "edit-sched") { const s = findS(); if (s) schedSheet(s); }
    else if (act === "confirm") { const s = findS(); if (s) confirmSheet(s); }
    else if (act === "edit-entry") { const e = state.entries.find((x) => x.id === b.dataset.id); if (e) entrySheet(e); }
    else if (act === "setup-add-out") $("#s-outs").append(setupOutRow()), bindAmounts($("#s-outs").lastElementChild);
    else if (act === "sample") {
      if (state.balanceSetAt && !confirm("지금 자료를 예시 자료로 바꾸시겠습니까?")) return;
      commit((s) => { const n = sampleState(today()); n.theme = s.theme; Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, n); }, "예시 자료를 넣었습니다. 설정 → 모두 지우기로 비울 수 있습니다", { undo: true });
      go("#/");
    } else if (act === "import") pickImport();
    else if (act === "export") download(`하루얼마-백업-${today()}.json`, exportJSON(state), "application/json");
    else if (act === "csv") csv();
    else if (act === "reset") {
      if (!confirm("모든 자료를 지우시겠습니까? 백업 파일이 없으면 되돌릴 수 없습니다.")) return;
      commit((s) => { const n = defaultState(); n.theme = s.theme; Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, n); }, "모두 지웠습니다", { undo: true });
      go("#/");
    }
  };

  const setup = $("#setup-form");
  if (setup) {
    $("#s-outs").append(setupOutRow());
    bindAmounts($("#s-outs"));
    setup.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const bal = readAmount($("#s-bal"));
      if (Number.isNaN(bal)) { toast("지금 잔액을 적어 주십시오"); $("#s-bal").focus(); return; }
      const incAmt = readAmount($("#s-inc"));
      const incDate = $("#s-inc-date").value;
      const buf = $("#s-buf").value.trim() ? readAmount($("#s-buf")) : 0;
      const outs = $$(".out-row").map((row) => ({
        name: $(".o-name", row).value.trim(), amount: readAmount($(".o-amt", row)), date: $(".o-date", row).value,
      })).filter((o) => o.amount > 0 && P.isISO(o.date));
      commit((s) => {
        s.balance = bal;
        s.balanceSetAt = new Date().toISOString();
        s.buffer = buf > 0 ? buf : 0;
        if (incAmt > 0 && P.isISO(incDate)) {
          const rep = $("#s-inc-rep").checked ? "monthly" : "none";
          const id = uid();
          s.scheduled.push({ id, type: "in", name: $("#s-inc-name").value.trim() || "월급", amount: incAmt, date: incDate, repeat: rep, day: rep === "monthly" ? Number(incDate.slice(8)) : undefined });
          s.period.incomeId = id;
        }
        for (const o of outs) s.scheduled.push({ id: uid(), type: "out", name: o.name || "나갈 돈", amount: o.amount, date: o.date, repeat: "none" });
      }, "계산했습니다! 날짜가 정해진 돈은 ‘예정’에서 더 추가할 수 있습니다");
    });
  }

  const sf = $("#settings-form");
  if (sf) {
    const sync = () => {
      const mode = $('input[name="mode"]:checked', sf).value;
      $$(".sub-field", sf).forEach((d) => { d.hidden = d.dataset.for !== mode; });
    };
    $$('input[name="mode"]', sf).forEach((r) => r.addEventListener("change", sync));
    $$('input[name="theme"]', sf).forEach((r) => r.addEventListener("change", () => {
      state.theme = r.value; applyTheme();
    }));
    sf.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const mode = $('input[name="mode"]:checked', sf).value;
      const date = $("#f-date", sf).value;
      if (mode === "date" && !P.isISO(date)) return toast("날짜를 골라 주십시오");
      const rawBuf = $("#f-buf", sf).value.trim();
      const buf = rawBuf ? readAmount($("#f-buf", sf)) : 0;
      if (Number.isNaN(buf) || buf < 0) return toast("남겨둘 돈을 숫자로 적어 주십시오");
      commit((s) => {
        s.period = { mode, incomeId: $("#f-income", sf).value || null, date: mode === "date" ? date : s.period.date };
        s.buffer = buf;
        s.unit = Number($("#f-unit", sf).value) || 100;
        if (linked && accounts().length) s.useAccounts = $$('input[name="acct"]:checked', sf).map((c) => c.value);
        s.theme = $('input[name="theme"]:checked', sf)?.value || "auto";
      }, "저장했습니다", { tdl: linked ? async () => {} : null });
    });
  }
}

/* ---------- 시작 ---------- */
window.addEventListener("hashchange", () => { if (sheet.open) sheet.close(); render(); window.scrollTo(0, 0); });
// 날짜가 바뀌면(자정이 지나 다시 열었을 때) 새로 계산
let lastDay = today();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  if (today() !== lastDay) lastDay = today();
  if (linked) { refresh().then(() => { if (!sheet.open) render(); }).catch(() => {}); return; }
  state = load();
  if (!sheet.open) render();
});
window.addEventListener("storage", (e) => {
  if (!e.key || !e.key.startsWith("haru-eolma") || linked) return;
  state = load();
  if (!sheet.open) render();
});

// 로그인돼 있으면 $TDL 과 연동해서 뜬다. 아니면 지금까지처럼 이 브라우저에만 저장한다
async function boot() {
  if (TDL.hasSession()) {
    try {
      await TDL.connect();
      if (TDL.linked()) { await refresh(); linked = true; }
    } catch (e) {
      console.warn("$TDL 연동 실패", e);
    }
  }
  render();
  if (TDL.hasSession() && !linked) toast("가계부에서 자료를 가져오지 못해 이 브라우저 자료로 보여 줍니다");
}
boot();
