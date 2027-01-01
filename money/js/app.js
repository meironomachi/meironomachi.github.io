import { initTheme, THEME_LABEL, client as meiroClient } from "../../meiro.js?v=1";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js?v=202701011241";
import {
  KINDS, kindName, DEFAULT_CATEGORIES, BANKS, kstDay, kstMonth, monthRange, shiftMonth, parseAmount, won, signedWon,
  parseBankRows, importKey, classify, normalizePlace, findCancelPairs, findTransferPairs, findManualMatch, fromScreenshotRows, parsePastedHistory, alignPdfRows, parseKstDateTime,
  isReal, debtText, ruleFits, debtBorrowings, monthSummary, budgetStatus, budgetAmount, debtTotal, debtPayments, debtCandidates, debtExcluded, changeRate, spendRate, accountBalance, savingDeposits, savingPlan, isSafebox, safeboxRows, safeboxBalance, safeboxByAccount, safeboxInterestRows, safeboxInterestTotal, effectiveKind, dailyFlow, debtStatus, frequentEntries,
  recurringDay, recurringActive, recurringDueMonths, recurringTx, recurringTotals, goalStatus, inflowByCat, CARRY_CAT, withCarry, payNet, payPlan,
} from "./money.js?v=202701011241";
import { monthSummary as paySummary } from "../../pay/js/pay.js";

const app = document.getElementById("app");
let sb = null;
const state = { user: null, profile: null };
// 계좌·분류·규칙·예산 (화면마다 새로 읽음)
const base = { accounts: [], categories: [], rules: [], budgets: [], recurring: [] };

/* ---------- 도우미 ---------- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const thisMonth = () => kstMonth(new Date().toISOString());
const monthLabel = (m) => `${Number(m.slice(0, 4))}년 ${Number(m.slice(5))}월`;
const dayLabel = (d) => { const t = new Date(`${d}T00:00:00Z`); return `${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 (${DOW[t.getUTCDay()]})`; };
const kstTime = (iso) => { const d = new Date(Date.parse(iso) + 9 * 3600 * 1000); return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };
const toLocalInput = (iso) => { const d = new Date(Date.parse(iso) + 9 * 3600 * 1000); return d.toISOString().slice(0, 16); };
const fromLocalInput = (v) => new Date(Date.parse(`${v}:00Z`) - 9 * 3600 * 1000).toISOString();
const catOf = (id) => base.categories.find((c) => c.id === id);
const accOf = (id) => base.accounts.find((a) => a.id === id);
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#868e96");
const remember = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } return null; };

function toast(msg, kind = "") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = msg;
  $("#toasts").append(el);
  setTimeout(() => el.remove(), 2800);
}

const ICON = {
  month: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  bank: '<path d="m3 10 9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
  budget: '<circle cx="12" cy="12" r="9"/><path d="M12 3v9l6 6"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  debt: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

/* ---------- 주소(#/경로?값) ---------- */
function parseHash() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, query = ""] = raw.split("?");
  return { path, params: new URLSearchParams(query) };
}
const go = (hash, replace = false) => {
  if (replace) history.replaceState(null, "", hash); else history.pushState(null, "", hash);
  route();
};
// 저장·삭제 뒤 같은 화면을 다시 그릴 때: 검색·필터 값과 스크롤 위치를 그대로 둠
const KEEP_INPUTS = ["q", "f-acc", "f-cat", "f-kind"];
const rerender = async () => {
  const y = window.scrollY;
  const kept = KEEP_INPUTS.map((id) => [id, document.getElementById(id)?.value]).filter(([, v]) => v !== undefined);
  await route();
  for (const [id, v] of kept) {
    const el = document.getElementById(id);
    if (el && el.value !== v) { el.value = v; el.dispatchEvent(new Event("input")); }
  }
  window.scrollTo(0, y);
};

/* ---------- 테마 ---------- */
const themeButton = (extra = "") => `<button class="btn ghost sm theme-btn ${extra}" type="button" data-act="theme" aria-label="${THEME_LABEL}" title="${THEME_LABEL}"><span class="moon">${icon("moon")}</span><span class="sun">${icon("sun")}</span></button>`;
initTheme(); // 밝기 단추는 /meiro.js 가 맡음 ([data-act="theme"])

/* ---------- 공통 틀 ---------- */
const TABS = [
  { path: "/", label: "이번 달", icon: "month" },
  { path: "/list", label: "내역", icon: "list" },
  { path: "/accounts", label: "계좌", icon: "bank" },
  { path: "/budget", label: "예산·분류", icon: "budget" },
  { path: "/debts", label: "부채", icon: "debt" },
  { path: "/import", label: "가져오기", icon: "upload" },
];
function shell(current, inner) {
  const name = state.profile?.nickname || state.user.email;
  return `<main class="wrap">
    <header class="top">
      <h1 class="money-mark"><a href="#/"><span>$</span>TDL</a></h1>
      <div class="who">
        <a class="btn ghost sm meiro-btn" href="/" title="meiro.kr 처음으로">MEIRO</a>
        <span>${esc(name)}</span>
        <a class="btn ghost sm" href="/account/?from=money">회원 관리</a>
        ${themeButton()}
        <button class="btn ghost sm" type="button" data-act="logout">로그아웃</button>
      </div>
    </header>
    <nav class="tabs" aria-label="가계부 메뉴">${TABS.map((t) => `<a href="#${t.path}" ${t.path === current ? 'aria-current="page"' : ""}>${icon(t.icon)}${t.label}</a>`).join("")}</nav>
    ${inner}
  </main>
  <button class="fab" type="button" id="fab" aria-label="빠른 입력">${icon("plus")}</button>`;
}
function bindShell() {
  $('[data-act="logout"]')?.addEventListener("click", async () => { await sb.auth.signOut(); go("#/login", true); });
  $("#fab")?.addEventListener("click", () => txDialog(null));
}
const loading = () => '<p class="muted">불러오는 중…</p>';
const fill = (html) => { const main = $("main"); main.lastElementChild.remove(); main.insertAdjacentHTML("beforeend", html); };
const monthNav = (path, m) => `<div class="month-nav">
    <a class="btn ghost sm" href="#${path}?m=${shiftMonth(m, -1)}" aria-label="이전 달">${icon("left")}</a>
    <h2>${monthLabel(m)}</h2>
    <a class="btn ghost sm" href="#${path}?m=${shiftMonth(m, 1)}" aria-label="다음 달">${icon("right")}</a>
    ${m !== thisMonth() ? `<a class="btn outline sm" href="#${path}">이번 달</a>` : ""}
  </div>`;

/* ---------- 데이터 ---------- */
async function loadBase() {
  const [a, c, r, b] = await Promise.all([
    sb.from("money_accounts").select("*").order("sort"),
    sb.from("money_categories").select("*").order("sort"),
    sb.from("money_rules").select("*"),
    sb.from("money_budgets").select("*"),
  ]);
  if (a.error) throw a.error;
  base.accounts = a.data ?? []; base.categories = (c.data ?? []).map((x) => ({ ...x, color: safeColor(x.color) }));
  base.rules = r.data ?? []; base.budgets = b.data ?? [];
  // 처음 쓰는 날: 기본 분류와 카카오뱅크·현금 계좌를 만들어 둠
  if (!base.categories.length) {
    await sb.from("money_categories").insert(DEFAULT_CATEGORIES);
    base.categories = ((await sb.from("money_categories").select("*").order("sort")).data ?? []);
  }
  if (!base.accounts.length) {
    await sb.from("money_accounts").insert([{ name: "카카오뱅크", bank: "kakao", sort: 0 }, { name: "현금", bank: "cash", sort: 1 }]);
    base.accounts = ((await sb.from("money_accounts").select("*").order("sort")).data ?? []);
  }
  // 고정 수입·지출 (표가 아직 없으면 건너뜀)
  const rec = await sb.from("money_recurring").select("*").order("created_at");
  base.recurring = rec.error ? [] : rec.data ?? [];
  await materializeRecurring();
}

/** 날짜가 지난 고정 항목을 내역으로 만듦. 같은 달에 두 번 만들지 않음 (이미 있으면 건너뜀) */
async function materializeRecurring() {
  if (!base.recurring.length) return;
  const today = kstDay(new Date().toISOString());
  const data = await selectAll(() => sb.from("money_transactions").select("recurring_id, recurring_month").not("recurring_id", "is", null));
  const made = new Set((data ?? []).map((t) => `${t.recurring_id}|${t.recurring_month}`));
  const rows = base.recurring.flatMap((r) => recurringDueMonths(r, today).filter((m) => !made.has(`${r.id}|${m}`)).map((m) => recurringTx(r, m)));
  if (rows.length) await sb.from("money_transactions").insert(rows);
}
// Supabase는 한 번에 최대 1,000줄만 돌려줌 → 다 받을 때까지 나눠서 읽음
async function selectAll(build, size = 1000) {
  const out = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await build().order("id").range(from, from + size - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < size) return out;
  }
}

async function loadMonth(m) {
  const [from, to] = monthRange(m);
  const data = await selectAll(() => sb.from("money_transactions").select("*").gte("occurred_at", from).lt("occurred_at", to));
  return data.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
}

/** 부채를 가릴 때 들여다볼 거래. 부채 탭과 첫 화면이 똑같은 것을 본다.
 *
 * 예전에는 첫 화면만 서버에서 곳 이름으로 미리 걸러 받았는데, 서버의 ilike 는
 * 글자를 그대로 보고 화면 규칙(normalizePlace)은 띄어쓰기·점을 지우고 봐서
 * 두 화면의 '남은 빚'이 서로 달랐다. 거르는 규칙을 두 벌 두는 한 또 어긋나므로,
 * 거래는 통째로 받아 오고 어느 것이 이 부채인지는 화면 규칙 한 곳에서만 정한다.
 * 부채에 쓰는 칸만 받아 와 가볍게 둔다.
 */
const debtTxColumns = "id, occurred_at, amount, place, tx_type, memo, planned, kind";
const loadDebtTxs = () =>
  selectAll(() => sb.from("money_transactions").select(debtTxColumns));

/* ---------- 로그인 ---------- */
function renderLogin() {
  document.title = "로그인 — $TDL";
  app.innerHTML = `<a class="home-link" href="/" title="meiro.kr 처음으로">← MEIRO</a>${themeButton("corner")}<main class="auth"><div class="paper">
    <h1 class="money-mark" style="text-align:center"><a href="#/"><span>$</span>TDL</a></h1>
    <form id="auth-form">
      <label class="field">이메일<input class="input" id="email" type="email" required autocomplete="email"></label>
      <label class="field">비밀번호<input class="input" id="pw" type="password" minlength="6" required autocomplete="current-password"></label>
      <button class="btn primary" type="submit">로그인</button>
    </form>
    <p class="muted small" style="text-align:center;margin-top:16px">계정이 없으면 <a href="/saytqtul/#/auth">일기장에서 가입</a>해 주십시오.</p>
    <p class="find-links"><a href="/saytqtul/#/find-id">아이디(이메일) 찾기</a><span aria-hidden="true">·</span><a href="/saytqtul/#/forgot">비밀번호 찾기</a></p>
  </div></main>`;
  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.signInWithPassword({ email: $("#email").value.trim(), password: $("#pw").value });
    if (error) toast("로그인에 실패했습니다. 이메일과 비밀번호를 확인해 주십시오.", "error");
  };
}

/* ---------- 예정 내역 ---------- */
// 아직 실제로 오가지 않은 돈: 합계·잔액에는 안 넣고, 이 달 화면에 따로 모아 보여 줌. 눌러서 고치거나 확정
function plannedSection(txs) {
  const list = txs.filter((t) => t.planned);
  if (!list.length) return "";
  const inn = list.filter((t) => t.amount > 0 && effectiveKind(t) === "income").reduce((s, t) => s + t.amount, 0);
  const out = list.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);
  return `<section class="paper planned-card"><div class="section-head"><h3>예정</h3><span class="muted small">${inn ? `들어올 돈 ${won(inn)}` : ""}${inn && out ? " · " : ""}${out ? `나갈 돈 ${won(out)}` : ""} · 합계·잔액에 아직 안 넣음</span></div>
    <ul class="tx-list">${list.sort((a, b) => a.occurred_at.localeCompare(b.occurred_at)).map(txRow).join("")}</ul></section>`;
}

/* ---------- 이번 달 ---------- */
/* ---------- 전월 이월금 ----------
   그 달 장부만 봐도 읽히도록, 달마다 계좌마다 '전월 이월금' 한 줄을 적어 둔다.
   금액은 그 달 1일 0시(한국) 직전까지의 그 계좌 잔액.
   이 줄은 계좌 잔액에 안 들어간다 (money.js 의 isReal 에서 뺌). 안 그러면 두 번 세진다.
   월 수입 합계에는 withCarry 로 넣는다.
   뒤늦게 지난달 내역을 가져오면 이월금도 달라지므로 그 달을 볼 때마다 다시 맞춘다. */
async function syncCarry(m) {
  const at = monthRange(m)[0];
  const [before, have] = await Promise.all([
    selectAll(() => sb.from("money_transactions").select("*").lt("occurred_at", at)),
    selectAll(() => sb.from("money_transactions").select("*").eq("carry_month", m)),
  ]);
  const add = [], del = [], upd = [];
  for (const a of base.accounts) {
    const want = Math.round(accountBalance(a, before, base.categories));
    const row = have.find((t) => t.kind === "carry" && t.carry_month === m && t.account_id === a.id);
    // 0원이면 적을 것이 없다 (금액이 0인 내역은 애초에 못 넣는다)
    if (!want) { if (row) del.push(row.id); continue; }
    if (!row) add.push({ account_id: a.id, occurred_at: at, amount: want, kind: "carry", place: "전월 이월금", carry_month: m });
    else if (row.amount !== want) upd.push({ id: row.id, amount: want });
  }
  if (!add.length && !del.length && !upd.length) return false;
  if (add.length) await sb.from("money_transactions").insert(add);
  if (del.length) await sb.from("money_transactions").delete().in("id", del);
  for (const u of upd) await sb.from("money_transactions").update({ amount: u.amount }).eq("id", u.id);
  return true;
}

/* ---------- PAY 급여 ----------
   PAY(../pay)에서 계산한 전월 급여(세후)를 이 달의 '급여' 예정 한 줄로 넣고, PAY가 바뀌면 금액을 따라 맞춘다.
   은행 파일을 가져오면 실제 입금으로 확정된다. 지운 달은 다시 만들지 않는다 */
const payOff = (from) => `money-pay-off-${from}`;
async function syncPay(m) {
  const from = shiftMonth(m, -1);
  const cat = base.categories.find((c) => c.kind === "income" && c.name === "급여");
  if (!cat || !base.accounts.length || remember(payOff(from)) || base.recurring.some((r) => r.category_id === cat.id && recurringActive(r, m))) return false;
  const since = kstDay(new Date(Date.parse(`${from}-01T00:00:00+09:00`) - 7 * 86400000).toISOString()); // 주휴수당은 전달 마지막 주부터 봄
  const [places, shifts, months, bonuses, recent] = await Promise.all([
    selectAll(() => sb.from("pay_places").select("*")),
    selectAll(() => sb.from("pay_shifts").select("*").gte("work_date", since).lt("work_date", `${m}-01`)),
    selectAll(() => sb.from("pay_months").select("*").eq("month", from)),
    selectAll(() => sb.from("pay_bonuses").select("*")),
    selectAll(() => sb.from("money_transactions").select("*").eq("category_id", cat.id).gte("occurred_at", monthRange(from)[0]).lt("occurred_at", monthRange(shiftMonth(m, 1))[1])),
  ]);
  const plan = payPlan({ month: m, net: payNet(paySummary(shifts, places, from, months, bonuses)), recent, categoryId: cat.id, accountId: base.accounts[0].id });
  if (!plan) return false;
  const q = sb.from("money_transactions");
  const { error } = await (plan.insert ? q.insert(plan.insert) : plan.remove ? q.delete().eq("id", plan.remove) : q.update(plan.update).eq("id", plan.id));
  return !error;
}

// 그려 둔 뒤에 맞추고, 달라졌을 때만 다시 그린다 (첫 화면이 늦어지지 않게).
// 다시 그리기는 달마다 한 번까지. 쓰기가 막혀 '달라짐'이 계속 참이어도 맴돌지 않는다
const carryDrew = new Set();
function syncCarryLater(m, route) {
  const here = () => (location.hash.split("?")[0] || "#/");
  const was = here();
  Promise.all([syncCarry(m), m === thisMonth() ? syncPay(m).catch(() => false) : false]).then((done) => {
    if (!done.some(Boolean) || carryDrew.has(m)) return;
    carryDrew.add(m);
    if (here() === was && was === route) rerender();
  }).catch(() => {});
}

async function renderMonth(params) {
  const m = params.get("m") || thisMonth();
  document.title = `${monthLabel(m)} — $TDL`;
  app.innerHTML = shell("/", loading());
  bindShell();
  // 부채는 달과 상관없이 '지금 남은 것'이라, 이번 달을 볼 때만 보여 준다.
  // 상환은 거래내역에서 저절로 붙으므로 그때는 거래를 통째로 받아 온다
  // (이 달 거래만 보면 지난달까지 갚은 것이 빠진다). 부채 목록을 기다릴 일이
  // 없으므로 나머지와 나란히 받고, 터져도 '남은 빚'만 비우고 화면은 그린다
  const wantDebt = m === thisMonth();
  const [txs, prev, dRes, pRes, debtTxs] = await Promise.all([
    loadMonth(m), loadMonth(shiftMonth(m, -1)),
    sb.from("money_debts").select("*").order("sort"),
    sb.from("money_debt_payments").select("*"),
    wantDebt ? loadDebtTxs().catch(() => []) : [],
  ]);
  const debts0 = dRes.data ?? [];
  const debt = debtTotal(debts0, pRes.data ?? [], kstDay(new Date().toISOString()), debtTxs);
  shown = txs;
  // 수입에는 전월 이월금도 넣는다 (적금·보증금 계좌의 이월금은 빼고)
  const sumTxs = withCarry(txs, base.accounts), sumPrev = withCarry(prev, base.accounts);
  const s = monthSummary(sumTxs), p = monthSummary(sumPrev);
  const flow = dailyFlow(sumTxs, m, kstDay(new Date().toISOString()));
  // 그 달 예산이 따로 있으면 그것, 없으면 기본 예산
  const bud = (id) => budgetAmount(base.budgets, id, m);
  const totalAmt = bud(null);
  const budgetIsMonthly = base.budgets.some((b) => b.month === m);
  const tb = budgetStatus(s.expense, totalAmt);
  const cats = base.categories.filter((c) => c.kind === "expense");
  const rows = [...cats.map((c) => ({ c, spent: s.byCat[c.id] ?? 0, before: p.byCat[c.id] ?? 0, budget: bud(c.id) }))]
    .filter((r) => r.spent || r.budget).sort((a, b) => b.spent - a.spent);
  const none = s.byCat.none ?? 0;
  // 수입·저축 목표와 이 달의 고정 항목
  const inflow = inflowByCat(sumTxs), prevInflow = inflowByCat(sumPrev);
  const incomeNone = txs.filter((t) => effectiveKind(t) === "income" && !t.category_id && !t.planned).reduce((sum, t) => sum + t.amount, 0);
  const incomeRows = [...base.categories.filter((c) => c.kind === "income"), CARRY_CAT]
    .map((c) => ({ c, amt: inflow[c.id] ?? 0, before: prevInflow[c.id] ?? 0, budget: bud(c.id) }))
    .filter((r) => r.amt || r.budget).sort((a, b) => b.amt - a.amt);
  const goals = base.categories.filter((c) => c.kind === "income" || c.kind === "saving")
    .map((c) => ({ c, got: inflow[c.id] ?? 0, goal: bud(c.id) })).filter((g) => g.goal);
  const fixed = base.recurring.filter((r) => recurringActive(r, m)).map((r) => ({ r, tx: txs.find((t) => t.recurring_id === r.id) }))
    .sort((a, b) => recurringDay(a.r, m).localeCompare(recurringDay(b.r, m)));
  const ft = recurringTotals(base.recurring, m);
  const daysLeft = m === thisMonth() ? (() => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo, 0)).getUTCDate() - Number(kstDay(new Date().toISOString()).slice(8)) + 1; })() : 0;

  fill(`${monthNav("/", m)}
    <section class="stats3">
      <div><span>수입</span><b class="in">${won(s.income)}</b>${inflow[CARRY_CAT.id] ? `<small>전월 이월금 ${won(inflow[CARRY_CAT.id])} 포함</small>` : ""}${changeRate(s.income, p.income) !== null ? `<small class="${s.income >= p.income ? "good" : ""}">지난달보다 ${Math.abs(changeRate(s.income, p.income))}% ${s.income >= p.income ? "더" : "덜"} 들어옴</small>` : ""}</div>
      <div><span>지출</span><b>${won(s.expense)}</b>${changeRate(s.expense, p.expense) !== null ? `<small class="${s.expense > p.expense ? "up" : "down"}">지난달보다 ${Math.abs(changeRate(s.expense, p.expense))}% ${s.expense > p.expense ? "더" : "덜"} 씀</small>` : ""}</div>
      <div><span>남은 돈</span><b class="${s.net < 0 ? "neg" : ""}">${signedWon(s.net)}</b>${spendRate(s.expense, s.income) !== null ? `<small class="${spendRate(s.expense, s.income) > 100 ? "up" : ""}">수입의 ${spendRate(s.expense, s.income)}%를 씀</small>` : ""}${s.saving ? `<small>저축 ${won(s.saving)}</small>` : ""}</div>
    </section>

    ${flowSection(flow)}

    <section class="paper budget-card">
      <div class="section-head"><h3>예산${budgetIsMonthly ? ` <span class="pill sm">${m.replace("-", ".")}만</span>` : ""}</h3><a class="btn ghost sm" href="#/budget?m=${m}">예산 정하기</a></div>
      ${totalAmt ? `<div class="budget-total">
          <div class="bt-line"><b>${won(s.expense)}</b><span class="muted"> / ${won(totalAmt)}</span><span class="bt-left ${tb.state}">${tb.state === "over" ? `${won(s.expense - totalAmt)} 넘음` : `${won(totalAmt - s.expense)} 남음`}</span></div>
          <div class="meter ${tb.state}"><span style="width:${Math.min(100, tb.ratio * 100)}%"></span></div>
          ${daysLeft > 0 && tb.state !== "over" ? `<p class="muted small">남은 ${daysLeft}일 동안 하루 ${won(Math.floor((totalAmt - s.expense) / daysLeft))}씩 쓸 수 있습니다</p>` : ""}
        </div>` : '<p class="empty-hint">아직 정한 예산이 없습니다.</p>'}
    </section>

    ${debt.count && m === thisMonth() ? `<section class="paper budget-card debt-card">
      <div class="section-head"><h3>갚아야 할 빚</h3><a class="btn ghost sm" href="#/debts">부채</a></div>
      <div class="budget-total">
        <div class="bt-line"><b>${won(debt.remaining)}</b><span class="muted"> / 빌린 ${won(debt.principal)}</span>
          <span class="bt-left ok">${Math.round((1 - debt.remaining / debt.principal) * 100)}% 갚음</span></div>
        <div class="meter ok"><span style="width:${Math.round((1 - debt.remaining / debt.principal) * 100)}%"></span></div>
        <p class="muted small">${debt.count}건${debt.thisMonth ? ` · 이번 달 ${won(debt.thisMonth)} 갚음` : " · 이번 달은 아직 갚은 내역이 없습니다"}${debt.nextDue ? ` · 가장 가까운 갚는 날 ${debt.nextDue.replace(/-/g, ".")}` : ""}</p>
      </div>
      <ul class="debt-mini">${debt.each.slice(0, 3).map((x) => `<li><span>${esc(x.debt.name)}</span><b>${won(x.st.remaining)}</b></li>`).join("")}</ul>
    </section>` : ""}

    ${goals.length ? `<section class="paper budget-card"><div class="section-head"><h3>수입·저축 목표</h3><a class="btn ghost sm" href="#/budget">목표 정하기</a></div>
      <ul class="goal-rows">${goals.map((g) => { const st = goalStatus(g.got, g.goal); return `<li>
        <div class="bt-line"><span class="cat-name"><i class="dot" style="background:${g.c.color}"></i>${esc(g.c.name)}</span><b>${won(g.got)}</b><span class="muted"> / ${won(g.goal)}</span>
          <span class="bt-left goal-${st.state}">${st.state === "done" ? "목표 달성" : `${won(g.goal - g.got)} 남음`}</span></div>
        <div class="meter goal ${st.state}"><span style="width:${Math.min(100, st.ratio * 100)}%"></span></div></li>`; }).join("")}</ul></section>` : ""}

    ${fixed.length ? `<section class="fixed-section"><div class="section-head"><h3>고정 수입·지출</h3><a class="btn ghost sm" href="#/budget?to=fixed">관리</a></div>
      <ul class="fixed-rows">${fixed.map(({ r, tx }) => `<li class="${tx ? "done" : ""}">
        <span class="fx-day">${Number(recurringDay(r, m).slice(8))}일</span>
        <span class="fx-name">${esc(r.name)}<span class="muted small">${esc(accOf(r.account_id)?.name ?? "")}</span></span>
        <span class="fx-state small">${tx ? (r.kind === "income" ? "들어옴" : "나감") : "예정"}</span>
        <span class="fx-amt ${r.kind}">${signedWon(r.kind === "income" ? r.amount : -r.amount)}</span></li>`).join("")}</ul>
      <p class="muted small">이 달 고정 수입 ${won(ft.income)} · 고정 지출 ${won(ft.expense)}${ft.saving ? ` · 고정 저축 ${won(ft.saving)}` : ""}</p></section>` : ""}

    <section class="donuts" aria-label="지출·수입 비율">
      ${donut("지출", s.expense, [...rows.map((r) => ({ name: r.c.name, color: r.c.color, value: r.spent })), { name: "분류 없음", color: "var(--border)", value: none }])}
      ${donut("수입", s.income, [...incomeRows.map((r) => ({ name: r.c.name, color: r.c.color, value: r.amt })), { name: "분류 없음", color: "var(--border)", value: incomeNone }])}
    </section>
    ${catDetails({ key: "expense", title: "분류별 지출", m, total: s.expense, rows: rows.map((r) => ({ c: r.c, amt: r.spent, before: r.before, budget: r.budget })), none })}
    ${catDetails({ key: "income", title: "분류별 수입", m, total: s.income, none: incomeNone, rows: incomeRows })}

    ${plannedSection(txs)}
    ${txs.length ? `<section class="recent"><div class="section-head"><h3>최근 내역</h3><a class="btn ghost sm" href="#/list?m=${m}">전체 보기</a></div>${txList(txs.slice(0, 6))}</section>` : ""}`);
  bindTxRows();
  bindFlow(flow);
  syncCarryLater(m, "#/");
}

/* ---------- 날짜별 지출·수입 꺾은선그래프 ---------- */
// 축 하나(원), 선 2개(지출·수입). 그래프 칸 너비에 맞춰 그리고, 손가락·마우스를 올리면 그날 금액을 보여 줌
const shortWon = (n) => (n >= 100000000 ? `${+(n / 100000000).toFixed(1)}억` : n >= 10000 ? `${+(n / 10000).toFixed(n >= 100000 ? 0 : 1)}만` : n.toLocaleString("ko-KR"));
const dayLabelShort = (d) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`;
// 보기: 지출·수입(날마다) / 지출만(날마다, 작은 지출도 크게) / 누적(그날까지 더한 값)
const FLOW_MODES = [
  { id: "both", name: "지출·수입", title: "날짜별 지출·수입", series: [["out", "지출"], ["in", "수입"]] },
  { id: "out", name: "지출만", title: "날짜별 지출", series: [["out", "지출"]] },
  { id: "cum", name: "누적", title: "이 달 누적 지출·수입", series: [["out", "지출"], ["in", "수입"]], cumulative: true },
];
function flowSection(flow) {
  if (!flow.length || !flow.some((d) => d.out || d.in)) return "";
  let co = 0, ci = 0;
  const rows = flow.map((d) => ({ ...d, co: (co += d.out), ci: (ci += d.in) })).filter((d) => d.out || d.in);
  return `<section class="paper flow-card">
    <div class="section-head"><h3 id="flow-title">날짜별 지출·수입</h3></div>
    <div class="seg flow-seg" role="tablist">${FLOW_MODES.map((m) => `<button type="button" role="tab" data-flow="${m.id}">${m.name}</button>`).join("")}</div>
    <div class="flow-legend" id="flow-legend"></div>
    <div class="flow-chart" id="flow-chart" role="img"></div>
    <details class="flow-table"><summary class="muted small">표로 보기</summary>
      <div class="table-scroll"><table class="import-table"><thead><tr><th>날짜</th><th class="r">지출</th><th class="r">수입</th><th class="r">누적 지출</th><th class="r">누적 수입</th></tr></thead>
      <tbody>${rows.map((d) => `<tr><td>${dayLabelShort(d.day)}</td><td class="r">${won(d.out)}</td><td class="r">${won(d.in)}</td><td class="r">${won(d.co)}</td><td class="r">${won(d.ci)}</td></tr>`).join("")}</tbody></table></div>
    </details>
  </section>`;
}
function bindFlow(flow) {
  const el = $("#flow-chart");
  if (!el) return;
  let mode = FLOW_MODES.find((m) => m.id === remember("money-flow-mode")) ?? FLOW_MODES[0];
  const draw = () => {
    const data = mode.cumulative ? (() => { let o = 0, i = 0; return flow.map((d) => ({ ...d, out: (o += d.out), in: (i += d.in) })); })() : flow;
    const series = mode.series;
    $("#flow-title").textContent = mode.title;
    $$("[data-flow]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.flow === mode.id)));
    // 선이 하나면 제목이 곧 이름이라 범례를 빼고, 둘이면 범례 + 선 끝 이름표
    $("#flow-legend").innerHTML = series.length > 1 ? series.map(([k, name]) => `<span class="lg ${k}">${name}</span>`).join("") : "";
    el.setAttribute("aria-label", `${mode.title} 꺾은선그래프`);
    const W = Math.max(280, el.clientWidth), H = 200, L = 40, R = series.length > 1 ? 40 : 16, T = 12, B = 24;
    const max = Math.max(1, ...data.map((d) => Math.max(...series.map(([k]) => d[k]))));
    const step = 10 ** Math.floor(Math.log10(max)), top = Math.ceil(max / step) * step;
    const n = data.length;
    const x = (i) => L + (n === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
    const y = (v) => T + (H - T - B) * (1 - v / top);
    const path = (k) => data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join("");
    const ticks = [0, top / 2, top];
    const xs = [...new Set([0, ...[4, 9, 14, 19, 24].filter((i) => i < n - 2), n - 1])];
    let ends = "";
    if (series.length > 1) {
      // 두 선 끝이 가까우면 위아래로 벌리고, 아래 날짜 글자와 겹치지 않게 바닥선 위로 올림
      let [yo, yi] = series.map(([k]) => y(data[n - 1][k]));
      if (Math.abs(yo - yi) < 16) { const mid = (yo + yi) / 2, up = yo <= yi; yo = mid + (up ? -8 : 8); yi = mid + (up ? 8 : -8); }
      const over = Math.max(yo, yi) - (H - B - 6);
      if (over > 0) { yo -= over; yi -= over; }
      ends = `<text class="end" x="${x(n - 1) + 6}" y="${yo + 4}">${series[0][1]}</text><text class="end" x="${x(n - 1) + 6}" y="${yi + 4}">${series[1][1]}</text>`;
    }
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
      ${ticks.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v ? shortWon(v) : "0"}</text>`).join("")}
      ${xs.map((i) => `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="middle">${Number(data[i].day.slice(8))}일</text>`).join("")}
      ${series.map(([k]) => `<path class="ln ${k}" d="${path(k)}"/>`).join("")}
      ${ends}
      <g class="hover" visibility="hidden"><line class="cross" y1="${T}" y2="${H - B}"/>${series.map(([k]) => `<circle class="dot ${k}" r="4"/>`).join("")}</g>
      <rect class="hit" x="${L - 10}" y="0" width="${W - L - R + 20}" height="${H}"/>
    </svg><div class="flow-tip" hidden></div>`;
    const svg = el.querySelector("svg"), hov = svg.querySelector(".hover"), tip = el.querySelector(".flow-tip");
    const show = (e) => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      const i = Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1))));
      const d = data[i], cx = x(i);
      hov.setAttribute("visibility", "visible");
      hov.querySelector(".cross").setAttribute("x1", cx); hov.querySelector(".cross").setAttribute("x2", cx);
      for (const [k] of series) { const c = hov.querySelector(`.dot.${k}`); c.setAttribute("cx", cx); c.setAttribute("cy", y(d[k])); }
      tip.hidden = false;
      tip.innerHTML = `<b>${dayLabelShort(d.day)}${mode.cumulative ? "까지" : ""}</b>${series.map(([k, name]) => `<span><i class="sw ${k}"></i>${name} ${won(d[k])}</span>`).join("")}`;
      tip.style.left = `${Math.min(W - tip.offsetWidth - 4, Math.max(4, cx - tip.offsetWidth / 2))}px`;
    };
    const hide = () => { hov.setAttribute("visibility", "hidden"); tip.hidden = true; };
    const hit = svg.querySelector(".hit");
    hit.addEventListener("pointermove", show); hit.addEventListener("pointerdown", show); hit.addEventListener("pointerleave", hide);
  };
  $$("[data-flow]").forEach((btn) => btn.onclick = () => { mode = FLOW_MODES.find((m) => m.id === btn.dataset.flow); remember("money-flow-mode", mode.id); draw(); });
  draw();
  let w = el.clientWidth;
  new ResizeObserver(() => { if (el.isConnected && el.clientWidth !== w) { w = el.clientWidth; draw(); } }).observe(el);
}

/** 원그래프 (도넛): 큰 분류 5개 + 나머지는 '그 밖' */
function donut(title, total, slices) {
  let list = slices.filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  if (list.length > 6) {
    const rest = list.slice(5).reduce((sum, x) => sum + x.value, 0);
    list = [...list.slice(0, 5), { name: "그 밖", color: "var(--muted-fg)", value: rest }];
  }
  const R = 46, C = 2 * Math.PI * R, sum = list.reduce((a, x) => a + x.value, 0);
  let acc = 0;
  const arcs = list.map((x) => {
    const len = (x.value / sum) * C, gap = list.length > 1 ? Math.min(1.5, len / 3) : 0;
    const arc = `<circle cx="60" cy="60" r="${R}" fill="none" stroke="${x.color}" stroke-width="18" stroke-dasharray="${Math.max(0, len - gap)} ${C}" stroke-dashoffset="${-acc}" transform="rotate(-90 60 60)"><title>${esc(x.name)} ${won(x.value)}</title></circle>`;
    acc += len;
    return arc;
  }).join("");
  return `<figure class="donut">
    <figcaption>${title}</figcaption>
    <div class="donut-body">
      <svg viewBox="0 0 120 120" role="img" aria-label="${title} ${won(total)}${list.map((x) => `, ${x.name} ${Math.round((x.value / sum) * 100)}%`).join("")}">
        <circle cx="60" cy="60" r="${R}" fill="none" stroke="var(--muted)" stroke-width="18"/>${sum ? arcs : ""}
        <text x="60" y="66" text-anchor="middle" class="d-total">${total >= 10000 ? `${Math.round(total / 1000) / 10}만` : total.toLocaleString("ko-KR")}</text>
      </svg>
      ${sum ? `<ul class="d-legend">${list.map((x) => `<li><i style="background:${x.color}"></i><span>${esc(x.name)}</span><b>${Math.round((x.value / sum) * 100)}%</b></li>`).join("")}</ul>`
        : `<p class="muted small">이 달의 ${title}이 없습니다</p>`}
    </div>
  </figure>`;
}

/** 분류별 지출·수입: 눌러서 펼치고 접음 (펼친 상태는 이 기기에 기억) */
function catDetails({ key, title, m, total, rows, none }) {
  const income = key === "income";
  const max = Math.max(1, none, ...rows.map((r) => Math.max(r.amt, r.budget ?? 0)));
  const pct = (n) => Math.min(100, (n / max) * 100);
  const open = remember(`money-open-${key}`) === "1";
  const count = rows.filter((r) => r.amt).length + (none ? 1 : 0);
  const body = rows.length || none ? `<ul class="cat-rows">${rows.map((r) => {
      const st = income ? goalStatus(r.amt, r.budget) : budgetStatus(r.amt, r.budget), ch = changeRate(r.amt, r.before);
      const color = income ? r.c.color : st.state === "over" ? "var(--danger)" : st.state === "warn" ? "var(--warn)" : r.c.color;
      return `<li><a href="#/list?m=${m}&${r.c === CARRY_CAT ? "k=carry" : `c=${r.c.id}`}">
        <span class="cat-name"><i class="dot" style="background:${r.c.color}"></i>${esc(r.c.name)}</span>
        <span class="cat-amt">${won(r.amt)}${r.budget ? `<span class="muted"> / ${won(r.budget)}${income ? " 목표" : ""}</span>` : ""}</span>
        <span class="cat-bar ${st.state}"><span style="width:${pct(r.amt)}%;background:${color}"></span>${r.budget ? `<i class="cap" style="left:${pct(r.budget)}%"></i>` : ""}</span>
        <span class="cat-ch muted small">${ch === null ? "" : ch === 0 ? "지난달과 같음" : `지난달보다 ${ch > 0 ? "+" : ""}${ch}%`}</span>
      </a></li>`;
    }).join("")}
    ${none ? `<li><a href="#/list?m=${m}&c=none&k=${key}"><span class="cat-name"><i class="dot" style="background:var(--border)"></i>분류 없음</span><span class="cat-amt">${won(none)}</span><span class="cat-bar"><span style="width:${pct(none)}%;background:var(--muted-fg)"></span></span><span class="cat-ch muted small">눌러서 분류하기</span></a></li>` : ""}
    </ul>` : `<p class="empty">이 달의 ${income ? "수입" : "지출"}이 없습니다.</p>`;
  return `<details class="cat-section" data-open-key="${key}" ${open ? "open" : ""}>
    <summary><h3>${title}</h3><span class="cat-sum"><b class="${income ? "in" : ""}">${won(total)}</b><span class="muted small">${count ? `${count}개 분류` : ""}</span></span></summary>
    ${body}
  </details>`;
}
document.addEventListener("toggle", (e) => {
  const key = e.target.dataset?.openKey;
  if (key) remember(`money-open-${key}`, e.target.open ? "1" : "0");
}, true);

/* ---------- 내역 ---------- */
function txRow(t) {
  const c = catOf(t.category_id), a = accOf(t.account_id);
  // 합계와 같은 잣대로 보여 준다. 저장된 종류가 '지출' 이어도 세이프박스는 저축으로 적힌다
  const kind = effectiveKind(t);
  // 전월 이월금은 저절로 적히고 저절로 맞춰지는 줄이라 누르지 못하게 한다
  if (t.kind === "carry") return `<li><div class="tx tx-carry">
    <span class="tx-cat carry-cat">이월</span>
    <span class="tx-main"><b>전월 이월금</b><span class="muted small">${esc(a?.name ?? "")} · 지난달 말 잔액</span></span>
    <span class="tx-amt carry">${won(t.amount)}</span>
  </div></li>`;
  const title = t.place || c?.name || t.tx_type || kindName(kind);
  const tag = (t.planned ? '<span class="tag planned">예정</span>' : "") + (t.recurring_id ? '<span class="tag fixed">고정</span>' : "") + (kind === "expense" || kind === "income" ? "" : `<span class="tag ${kind}">${kindName(kind)}</span>`);
  return `<li><button type="button" class="tx${t.planned ? " is-planned" : ""}" data-tx="${t.id}">
    <span class="tx-check" aria-hidden="true"></span>
    <span class="tx-cat" style="--c:${(kind === t.kind ? c : null)?.color ?? "var(--border)"}">${esc(kind === t.kind ? (c?.name ?? "분류 없음") : kindName(kind))}</span>
    <span class="tx-main"><b>${esc(title)}</b><span class="muted small">${t.planned ? `${kstDay(t.occurred_at).slice(5).replace("-", ".")} ` : ""}${kstTime(t.occurred_at)} · ${esc(a?.name ?? "")}${t.memo ? ` · ${esc(t.memo)}` : ""}${t.source === "manual" ? " · 직접 입력" : ""}</span></span>
    <span class="tx-amt ${kind}">${tag}${signedWon(t.amount)}</span>
  </button></li>`;
}
function txList(txs) {
  const days = [...new Set(txs.map((t) => kstDay(t.occurred_at)))];
  return days.map((d) => {
    const list = txs.filter((t) => kstDay(t.occurred_at) === d);
    const out = list.filter((t) => effectiveKind(t) === "expense" && !t.planned).reduce((s, t) => s - t.amount, 0);
    return `<div class="day"><h4>${dayLabel(d)}${out ? `<span>지출 ${won(out)}</span>` : ""}</h4><ul class="tx-list">${list.map(txRow).join("")}</ul></div>`;
  }).join("");
}
let shown = [];
// pick이 있으면(여러 개 고르기) 누를 때 고치기 창 대신 고르기
function bindTxRows(pick) {
  $$("[data-tx]").forEach((b) => b.onclick = () => (pick ? pick(b) : txDialog(shown.find((t) => t.id === b.dataset.tx))));
}

async function renderList(params) {
  const m = params.get("m") || thisMonth();
  document.title = `내역 ${monthLabel(m)} — $TDL`;
  app.innerHTML = shell("/list", loading());
  bindShell();
  const txs = await loadMonth(m);
  shown = txs;
  fill(`${monthNav("/list", m)}
    <div class="filters">
      <input class="input" id="q" type="search" placeholder="어디서, 메모 검색" aria-label="내역 검색" value="${esc(params.get("q") ?? "")}">
      <select class="input" id="f-acc" aria-label="계좌"><option value="">모든 계좌</option>${base.accounts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select>
      <select class="input" id="f-cat" aria-label="분류"><option value="">모든 분류</option><option value="none">분류 없음</option>${base.categories.map((c) => `<option value="${c.id}" ${params.get("c") === c.id ? "selected" : ""}>${kindName(c.kind)} · ${esc(c.name)}</option>`).join("")}</select>
      <select class="input" id="f-kind" aria-label="종류"><option value="">모든 종류</option>${KINDS.map((k) => `<option value="${k.id}">${k.name}</option>`).join("")}</select>
    </div>
    <div class="list-bar"><p class="muted small" id="count"></p>
      <button class="btn ghost sm" type="button" id="sel-toggle">여러 개 지우기</button></div>
    <div class="sel-bar" id="sel-bar" hidden>
      <span id="sel-count">0건 선택</span>
      <button class="btn ghost sm" type="button" id="sel-all">보이는 내역 모두 선택</button>
      <button class="btn ghost sm" type="button" id="sel-none">선택 해제</button>
      <span style="flex:1"></span>
      <button class="btn sm danger-fill" type="button" id="sel-del" disabled>삭제</button>
    </div>
    <div id="rows"></div>`);
  if (params.get("c") === "none") $("#f-cat").value = "none";
  if (params.get("k")) $("#f-kind").value = params.get("k");
  const draw = () => {
    const q = $("#q").value.trim().toLowerCase(), acc = $("#f-acc").value, cat = $("#f-cat").value, kind = $("#f-kind").value;
    const list = txs.filter((t) => (!q || `${t.place} ${t.memo} ${t.tx_type}`.toLowerCase().includes(q)) && (!acc || t.account_id === acc)
      && (!cat || (cat === "none" ? !t.category_id && t.kind === (kind || "expense") : t.category_id === cat)) && (!kind || t.kind === kind));
    const real = list.filter(isReal), plannedN = list.filter((t) => t.planned).length;
    const out = real.filter((t) => effectiveKind(t) === "expense").reduce((s, t) => s - t.amount, 0), inc = withCarry(list, base.accounts).filter((t) => isReal(t) && effectiveKind(t) === "income").reduce((s, t) => s + t.amount, 0);
    $("#count").textContent = `${list.length - plannedN}건 · 지출 ${won(out)} · 수입 ${won(inc)}${plannedN ? ` · 예정 ${plannedN}건(합계 제외)` : ""}`;
    $("#rows").innerHTML = list.length ? txList(list) : '<p class="empty">내역이 없습니다.</p>';
    visible = list;
    $("#rows").classList.toggle("selecting", selecting);
    bindTxRows(selecting ? (b) => { picked.has(b.dataset.tx) ? picked.delete(b.dataset.tx) : picked.add(b.dataset.tx); syncSel(); } : null);
    syncSel();
  };
  // 여러 개 지우기: 고른 내역(이체 짝이면 반대쪽 내역도)을 한꺼번에 지움
  let selecting = false, visible = [];
  const picked = new Set();
  const syncSel = () => {
    $$("#rows [data-tx]").forEach((b) => b.setAttribute("aria-pressed", selecting ? String(picked.has(b.dataset.tx)) : "false"));
    $("#sel-count").textContent = `${picked.size}건 선택`;
    $("#sel-del").disabled = !picked.size;
    $("#sel-del").textContent = picked.size ? `${picked.size}건 삭제` : "삭제";
  };
  $("#sel-toggle").onclick = () => {
    selecting = !selecting; picked.clear();
    $("#sel-bar").hidden = !selecting;
    $("#sel-toggle").textContent = selecting ? "그만 고르기" : "여러 개 지우기";
    draw();
  };
  // 이월 줄은 저절로 맞춰지는 줄이라 고르지 않는다
  $("#sel-all").onclick = () => { visible.filter((t) => t.kind !== "carry").forEach((t) => picked.add(t.id)); syncSel(); };
  $("#sel-none").onclick = () => { picked.clear(); syncSel(); };
  $("#sel-del").onclick = async () => {
    const chosen = txs.filter((t) => picked.has(t.id));
    const pairs = [...new Set(chosen.map((t) => t.pair_id).filter(Boolean))];
    const partners = txs.filter((t) => t.pair_id && pairs.includes(t.pair_id) && !picked.has(t.id)).length;
    if (!confirm(`${chosen.length}건을 지우시겠습니까? 되돌릴 수 없습니다.${pairs.length ? `\n이체로 짝지어진 반대쪽 내역${partners ? ` ${partners}건` : ""}도 함께 지워집니다.` : ""}${chosen.some((t) => t.recurring_id) ? "\n'고정' 내역은 예산·분류의 고정 항목을 끝내지 않으면 다시 만들어집니다." : ""}`)) return;
    $("#sel-del").disabled = true; $("#sel-del").textContent = "지우는 중…";
    const ids = chosen.map((t) => t.id);
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await sb.from("money_transactions").delete().in("id", ids.slice(i, i + 100));
      if (error) { toast("지우지 못했습니다. 다시 해 주십시오.", "error"); syncSel(); return; }
    }
    if (pairs.length) await sb.from("money_transactions").delete().in("pair_id", pairs);
    for (const t of chosen) if (t.pay_month) remember(payOff(t.pay_month), "1");
    toast(`${ids.length}건을 지웠어요`);
    rerender();
  };
  ["q", "f-acc", "f-cat", "f-kind"].forEach((id) => $(`#${id}`).addEventListener("input", draw));
  draw();
  syncCarryLater(m, "#/list");
}

/* ---------- 분류 추가 (빠른 입력 창과 예산·분류 화면이 함께 씀) ---------- */
const CAT_COLORS = ["#5c7cfa", "#e8590c", "#2f9e44", "#e64980", "#f08c00", "#7950f2", "#1098ad", "#a0522d", "#d6336c", "#66a80f"];
const nextCatColor = () => CAT_COLORS.find((x) => !base.categories.some((c) => c.color.toLowerCase() === x)) ?? CAT_COLORS[base.categories.length % CAT_COLORS.length];
/** box 안에 추가 칸을 열고, '추가'를 누르면 저장한 분류를 onAdded 로 넘김. 폼 안에 있어도 Enter 가 바깥 폼을 저장하지 않게 함 */
function openCatAdd(box, kind, { onAdded, onClose }) {
  const label = `새 ${kindName(kind)} 분류`;
  box.innerHTML = `<input type="color" value="${nextCatColor()}" aria-label="${label} 색"><input class="input" maxlength="30" placeholder="${label} 이름" aria-label="${label} 이름"><button class="btn primary sm" type="button" data-cat-save>추가</button><button class="btn ghost sm" type="button" data-cat-cancel>취소</button>`;
  box.hidden = false;
  const [color, name] = $$("input", box), save = $("[data-cat-save]", box);
  const close = () => { box.hidden = true; box.innerHTML = ""; onClose?.(); };
  const submit = async () => {
    if (save.disabled) return;
    const v = name.value.trim();
    if (!v) { toast("분류 이름을 넣어 주십시오.", "error"); name.focus(); return; }
    if (base.categories.some((c) => c.kind === kind && c.name === v)) { toast(`'${v}' 분류가 이미 있습니다.`, "error"); name.focus(); return; }
    save.disabled = true;
    const sort = Math.max(-1, ...base.categories.map((c) => c.sort ?? 0)) + 1;
    const { data, error } = await sb.from("money_categories").insert({ name: v, kind, color: color.value, sort }).select().single();
    if (error || !data) { save.disabled = false; toast("분류를 추가하지 못했습니다.", "error"); return; }
    const added = { ...data, color: safeColor(data.color) };
    base.categories.push(added);
    toast(`'${v}' 분류를 추가했습니다`);
    close(); onAdded(added);
  };
  save.onclick = submit;
  $("[data-cat-cancel]", box).onclick = close;
  name.onkeydown = (e) => {
    if (e.key === "Enter") { e.preventDefault(); if (!e.isComposing) submit(); } // 한글을 조합하는 중이면 넘김
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
  };
  name.focus();
}

/* ---------- 빠른 입력 / 고치기 ---------- */
async function txDialog(tx) {
  const editing = !!tx;
  let kind = tx?.kind ?? "expense";
  const lastAcc = remember("money-last-account");
  const acc0 = tx?.account_id ?? (accOf(lastAcc) ? lastAcc : base.accounts[0]?.id);
  let freq = [];
  if (!editing) {
    const { data } = await sb.from("money_transactions").select("place, category_id, amount, kind").eq("source", "manual").order("created_at", { ascending: false }).limit(200);
    freq = frequentEntries(data ?? []);
  }
  const dlg = document.createElement("dialog");
  dlg.className = "tx-dialog";
  const kinds = KINDS.filter((k) => !["cancel", "carry"].includes(k.id) || kind === k.id);
  dlg.innerHTML = `<form method="dialog" id="tx-form">
    <h2>${editing ? "내역 고치기" : "빠른 입력"}</h2>
    <button class="btn ghost sm dialog-close" type="button" value="cancel" aria-label="닫기">닫기</button>
    <div class="seg" role="tablist">${kinds.map((k) => `<button type="button" role="tab" data-kind="${k.id}" aria-selected="${k.id === kind}" ${editing && tx.pair_id && k.id !== kind ? "disabled" : ""}>${k.name}</button>`).join("")}</div>
    <label class="amount-field"><span class="sr">금액</span><input class="input" id="t-amount" inputmode="numeric" autocomplete="off" placeholder="0" value="${tx ? Math.abs(tx.amount).toLocaleString("ko-KR") : ""}" required><span>원</span></label>
    ${freq.length ? `<div class="chips freq" id="freq">${freq.map((f, i) => `<button type="button" class="chip-btn" data-f="${i}">${esc(f.place)}</button>`).join("")}</div>` : ""}
    <div class="chips" id="t-cats"></div>
    <div class="cat-add" id="t-cat-add" hidden></div>
    <div class="grid2">
      <label class="field" id="acc-field"><span id="acc-label">계좌</span><select class="input" id="t-acc">${base.accounts.map((a) => `<option value="${a.id}" ${a.id === acc0 ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>
      <label class="field" id="to-field" hidden>받는 계좌<select class="input" id="t-to">${base.accounts.map((a, i) => `<option value="${a.id}" ${i === 1 ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>
      <label class="field" id="save-field" hidden>넣는 계좌 <span class="muted">(적금·저축 통장)</span><select class="input" id="t-save-to"><option value="">고르지 않음</option>${base.accounts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select></label>
      <label class="field">언제<input class="input" type="datetime-local" id="t-at" value="${toLocalInput(tx?.occurred_at ?? new Date().toISOString())}" required></label>
      <label class="field">어디서 · 누구<input class="input" id="t-place" value="${esc(tx?.place ?? "")}" placeholder="예: 스타벅스, 엄마"></label>
      <label class="field">메모<input class="input" id="t-memo" value="${esc(tx?.memo ?? "")}"></label>
    </div>
    <label class="check planned-check"><input type="checkbox" id="t-planned" ${tx?.planned ? "checked" : ""} ${tx?.source === "import" ? "disabled" : ""}> 예정 내역 <span class="muted small">(합계·잔액에 안 넣음)</span></label>
    <label class="check" id="rule-wrap" hidden><input type="checkbox" id="t-rule" checked> <span id="rule-text"></span></label>
    ${tx?.source === "import" ? `<p class="muted small">은행 파일에서 가져온 내역이에요${tx.tx_type ? ` (${esc(tx.tx_type)})` : ""}. 금액·계좌·시각은 파일 기준이라 고칠 수 없습니다.</p>` : ""}
    ${tx?.pay_month && tx.planned ? `<p class="muted small"><a href="../pay/">PAY</a>에서 계산한 ${Number(tx.pay_month.slice(5))}월 급여(세후)입니다. 금액은 PAY를 따라 저절로 맞춰지고, 은행 파일을 가져오면 실제 입금액으로 확정됩니다.</p>` : ""}
    <div class="actions">${editing ? '<button class="btn ghost danger" type="button" id="t-del">삭제</button><span style="flex:1"></span>' : ""}${tx?.planned ? '<button class="btn outline" type="button" id="t-confirm">확정</button>' : ""}<button class="btn primary" type="submit" id="t-save">저장</button></div>
  </form>`;
  document.body.append(dlg);
  let cat = tx?.category_id ?? null;
  const imported = tx?.source === "import";
  if (imported) { $("#t-amount", dlg).readOnly = true; $("#t-acc", dlg).disabled = true; $("#t-at", dlg).readOnly = true; }

  // 저축을 넣을 계좌: 이 분류로 마지막에 넣은 계좌 → 이름이 분류 이름과 맞는 계좌 → 없음
  const savingTarget = (catId) => {
    const last = remember(`money-saving-to-${catId ?? "none"}`);
    if (last !== null && (last === "" || accOf(last))) return last;
    const name = normalizePlace(catOf(catId)?.name ?? "");
    const hit = name && base.accounts.find((a) => { const n = normalizePlace(a.name), m = normalizePlace(a.saving_match ?? ""); return (m && (name.includes(m) || m.includes(name))) || n.includes(name) || (n && name.includes(n)); });
    return hit?.id ?? "";
  };
  const drawCats = () => {
    const list = base.categories.filter((c) => c.kind === (kind === "cancel" ? "expense" : kind));
    if (cat && !list.some((c) => c.id === cat)) cat = null;
    if (!cat && (kind === "transfer" || kind === "saving")) cat = list[0]?.id ?? null;
    $("#t-cats", dlg).innerHTML = list.map((c) => `<button type="button" class="chip-btn cat" data-c="${c.id}" aria-pressed="${c.id === cat}" style="--c:${c.color}">${esc(c.name)}</button>`).join("")
      + '<button type="button" class="chip-btn add" id="t-cat-new">+ 분류 추가</button>';
    const addBox = $("#t-cat-add", dlg), forKind = kind;
    $("#t-cat-new", dlg).hidden = !addBox.hidden;
    $("#t-cat-new", dlg).onclick = () => {
      $("#t-cat-new", dlg).hidden = true;
      openCatAdd(addBox, kind === "cancel" ? "expense" : kind, {
        // 저장하는 사이에 종류를 바꿨으면 고르지 않고 목록에만 넣음
        onAdded: (c) => { if (kind === forKind) cat = c.id; drawCats(); drawRule(); },
        onClose: () => { $("#t-cat-new", dlg).hidden = false; },
      });
    };
    $$("[data-c]", dlg).forEach((b) => b.onclick = () => { cat = cat === b.dataset.c ? null : b.dataset.c; drawCats(); drawRule(); });
    const transferNew = kind === "transfer" && !editing;
    $("#to-field", dlg).hidden = !transferNew;
    $("#save-field", dlg).hidden = !(kind === "saving" && !editing);
    if (kind === "saving" && !editing) $("#t-save-to", dlg).value = savingTarget(cat);
    $("#acc-label", dlg).textContent = transferNew ? "보내는 계좌" : "계좌";
  };
  // 같은 곳의 지난 내역 (분류 규칙을 정하면 함께 바꿈)
  let samePlace = [];
  const all = await selectAll(() => sb.from("money_transactions").select("id, place, kind, category_id, pair_id, amount"));
  // 부호가 어긋나는 것은 빼다 — '엄마' 를 수입으로 정한다고 엄마에게 보낸 돈까지
  // 수입이 되면 안 된다 (classify 의 ruleFits 와 같은 잣대)
  const sameAs = (place, k) => (all ?? []).filter((t) => t.id !== tx?.id && !t.pair_id && t.kind !== "cancel"
    && normalizePlace(t.place) === normalizePlace(place) && ruleFits({ kind: k }, t.amount));
  const drawRule = () => {
    const place = $("#t-place", dlg).value.trim();
    const show = !!place && !!cat && (!editing || cat !== tx.category_id || kind !== tx.kind);
    $("#rule-wrap", dlg).hidden = !show;
    if (!show) return;
    samePlace = sameAs(place, kind === "cancel" ? "expense" : kind).filter((t) => t.category_id !== cat || t.kind !== kind);
    const name = catOf(cat)?.name ?? "";
    $("#rule-text", dlg).textContent = samePlace.length
      ? `'${place}' 지난 내역 ${samePlace.length}건도 ${name}(으)로 바꾸고, 다음부터도 ${name}(으)로 분류`
      : `다음부터 '${place}'은(는) ${name}(으)로 분류`;
  };
  $$("[data-kind]", dlg).forEach((b) => b.onclick = () => {
    kind = b.dataset.kind;
    $("#t-cat-add", dlg).hidden = true; // 종류를 바꾸면 적던 새 분류는 닫음
    $$("[data-kind]", dlg).forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    drawCats(); drawRule();
  });
  $$("[data-f]", dlg).forEach((b) => b.onclick = () => {
    const f = freq[Number(b.dataset.f)];
    $("#t-place", dlg).value = f.place; cat = f.category_id;
    if (!$("#t-amount", dlg).value) $("#t-amount", dlg).value = f.amount.toLocaleString("ko-KR");
    drawCats(); drawRule();
  });
  // 금액은 입력하는 대로 쉼표를 붙임
  $("#t-amount", dlg).addEventListener("input", (e) => {
    const n = parseAmount(e.target.value.replace(/[^\d]/g, ""));
    e.target.value = n ? n.toLocaleString("ko-KR") : "";
  });
  $("#t-place", dlg).addEventListener("input", drawRule);
  drawCats(); drawRule();

  $(".dialog-close", dlg).onclick = () => dlg.close();
  dlg.addEventListener("close", () => dlg.remove());
  $("#t-del", dlg)?.addEventListener("click", async () => {
    if (!confirm(tx.pair_id ? "이 이체의 양쪽 내역을 모두 지우시겠습니까?" : "이 내역을 지우시겠습니까?")) return;
    const q = sb.from("money_transactions").delete();
    const { error } = await (tx.pair_id ? q.eq("pair_id", tx.pair_id) : q.eq("id", tx.id));
    if (error) { toast("지우지 못했습니다.", "error"); return; }
    if (tx.pay_month) remember(payOff(tx.pay_month), "1");
    dlg.close(); toast("지웠습니다"); rerender();
  });
  $("#t-confirm", dlg)?.addEventListener("click", () => { $("#t-planned", dlg).checked = false; $("#tx-form", dlg).requestSubmit(); });
  $("#tx-form", dlg).onsubmit = async (e) => {
    e.preventDefault();
    const n = parseAmount($("#t-amount", dlg).value);
    if (!n || n <= 0) { toast("금액을 넣어 주십시오.", "error"); return; }
    const sign = kind === "income" ? 1 : kind === "cancel" ? Math.sign(tx.amount) : -1;
    const place = $("#t-place", dlg).value.trim(), memo = $("#t-memo", dlg).value.trim();
    const at = fromLocalInput($("#t-at", dlg).value), acc = $("#t-acc", dlg).value;
    const planned = $("#t-planned", dlg).checked;
    $("#t-save", dlg).disabled = true;
    let error;
    if (editing) {
      const patch = { kind, category_id: cat, place, memo, planned };
      // 짝이 있는 내역은 원래 방향(나간 쪽 −, 들어온 쪽 +)을 그대로 둠
      // 적금 계좌에 직접 넣은 저축(+)도 방향을 유지
      if (!imported) Object.assign(patch, { amount: tx.pair_id || (kind === "saving" && tx.kind === "saving") ? Math.sign(tx.amount) * n : sign * n, account_id: acc, occurred_at: at });
      ({ error } = await sb.from("money_transactions").update(patch).eq("id", tx.id));
      // 짝(이체·적금 넣기)의 반대쪽도 금액·날짜·분류를 맞춤
      if (!error && tx.pair_id) {
        const other = { kind, category_id: cat, memo, planned };
        if (!imported) Object.assign(other, { amount: tx.amount < 0 ? n : -n, occurred_at: at });
        await sb.from("money_transactions").update(other).eq("pair_id", tx.pair_id).neq("id", tx.id);
      }
    } else if (kind === "transfer") {
      const to = $("#t-to", dlg).value;
      if (to === acc) { $("#t-save", dlg).disabled = false; toast("보내는 계좌와 받는 계좌가 같습니다.", "error"); return; }
      const pair_id = crypto.randomUUID();
      ({ error } = await sb.from("money_transactions").insert([
        { account_id: acc, occurred_at: at, amount: -n, kind, category_id: cat, place: place || accOf(to)?.name || "", memo, pair_id, planned },
        { account_id: to, occurred_at: at, amount: n, kind, category_id: cat, place: place || accOf(acc)?.name || "", memo, pair_id, planned },
      ]));
    } else if (kind === "saving" && $("#t-save-to", dlg).value) {
      // 저축 + 넣는 계좌: 통장에서 나간 돈(−)과 적금 계좌로 들어온 돈(+)을 짝으로 저장
      const to = $("#t-save-to", dlg).value;
      if (to === acc) { $("#t-save", dlg).disabled = false; toast("나가는 계좌와 넣는 계좌가 같습니다.", "error"); return; }
      remember(`money-saving-to-${cat ?? "none"}`, to);
      const pair_id = crypto.randomUUID();
      ({ error } = await sb.from("money_transactions").insert([
        { account_id: acc, occurred_at: at, amount: -n, kind, category_id: cat, place: place || catOf(cat)?.name || accOf(to)?.name || "", memo, pair_id, planned },
        { account_id: to, occurred_at: at, amount: n, kind, category_id: cat, place: place || accOf(acc)?.name || "", memo, pair_id, planned },
      ]));
    } else {
      if (kind === "saving") remember(`money-saving-to-${cat ?? "none"}`, "");
      ({ error } = await sb.from("money_transactions").insert({ account_id: acc, occurred_at: at, amount: sign * n, kind, category_id: cat, place, memo, planned }));
    }
    if (error) { $("#t-save", dlg).disabled = false; toast("저장하지 못했습니다.", "error"); return; }
    if (!$("#rule-wrap", dlg).hidden && $("#t-rule", dlg).checked) {
      const key = normalizePlace(place);
      const old = base.rules.find((r) => r.place === key);
      if (old) await sb.from("money_rules").update({ kind: kind === "cancel" ? "expense" : kind, category_id: cat }).eq("id", old.id);
      else await sb.from("money_rules").insert({ place: key, kind: kind === "cancel" ? "expense" : kind, category_id: cat });
      const ruleKind = kind === "cancel" ? "expense" : kind;
      for (let i = 0; i < samePlace.length; i += 100) {
        await sb.from("money_transactions").update({ kind: ruleKind, category_id: cat }).in("id", samePlace.slice(i, i + 100).map((t) => t.id));
      }
      if (samePlace.length) toast(`같은 곳 내역 ${samePlace.length}건도 바꿨어요`);
    }
    remember("money-last-account", acc);
    dlg.close();
    toast(editing ? (tx.planned && !planned ? "확정했습니다" : "고쳤습니다") : `${planned ? "예정 " : ""}${kindName(kind)} ${won(n)} 넣었어요`);
    rerender();
  };
  dlg.showModal();
  if (!editing) $("#t-amount", dlg).focus();
}

/* ---------- 계좌 ---------- */
async function renderAccounts(params) {
  if (params?.get("t") === "safebox") return await renderSafebox();
  document.title = "계좌 — $TDL";
  app.innerHTML = shell("/accounts", loading());
  bindShell();
  const all = await selectAll(() => sb.from("money_transactions").select("account_id, amount, balance_after, occurred_at, source, kind, place, tx_type, memo, pair_id, category_id, planned"));
  const lastImport = (id) => all.filter((t) => t.account_id === id && t.source === "import").map((t) => t.occurred_at).sort().at(-1);
  const sum = base.accounts.reduce((s, a) => s + accountBalance(a, all, base.categories), 0);
  const hasFileBal = (id) => all.some((t) => t.account_id === id && t.balance_after != null && !t.planned);
  // 예정 내역: 잔액에는 안 넣고 따로 보여 줌
  const plannedOf = (id) => all.filter((t) => t.planned && t.account_id === id);
  const plannedSum = all.filter((t) => t.planned).reduce((s, t) => s + t.amount, 0);
  const plannedNote = (id) => {
    const list = plannedOf(id);
    if (!list.length) return "";
    const v = list.reduce((s, t) => s + t.amount, 0);
    return `<p class="planned-note small">예정 ${signedWon(v)} · ${list.length}건 (잔액에 안 넣음)</p>`;
  };
  // 적금 계좌: 다른 통장에서 들어온 저축 내역 수와 마지막 날짜
  const savingNote = (a) => {
    if (!a.saving_match) return null;
    const dep = savingDeposits(a, all, base.categories);
    const last = dep.map((t) => t.occurred_at).sort().at(-1);
    return dep.length ? `적금 · '${a.saving_match}' 입금 ${dep.length}건 반영 (마지막 ${kstDay(last).replaceAll("-", ".")})` : `적금 · '${a.saving_match}' 이름으로 나간 내역이 아직 없어요`;
  };
  fill(`${accTabs("")}
    <p class="total-balance"><span class="muted">모든 계좌</span><b>${won(sum)}</b>${plannedSum ? `<span class="planned-note small">예정까지 더하면 ${won(sum + plannedSum)}</span>` : ""}</p>
    <ul class="accounts">${base.accounts.map((a) => {
      const li = lastImport(a.id);
      return `<li class="paper" data-id="${a.id}">
        <div class="acc-head"><span class="bank b-${a.bank}">${esc(BANKS.find((b) => b.id === a.bank)?.name ?? "")}</span><b>${esc(a.name)}</b><button class="btn ghost sm danger acc-del" type="button" data-del aria-label="${esc(a.name)} 계좌 삭제">삭제</button></div>
        <p class="acc-bal">${won(accountBalance(a, all, base.categories))}</p>
        ${plannedNote(a.id)}
        <p class="muted small">${savingNote(a) ?? (li ? `파일로 ${kstDay(li).replaceAll("-", ".")}까지 가져옴` : a.bank === "cash" ? "직접 입력으로 관리" : "아직 가져온 파일이 없습니다")}</p>
        ${isSavingAcc(a) ? `<a class="btn outline sm saving-link" href="#/saving?a=${a.id}">적금 계산 →</a>` : ""}
        <details><summary class="small">고치기</summary>
          <form class="acc-edit grid2">
            <label class="field">이름<input class="input" name="name" value="${esc(a.name)}" required></label>
            <label class="field">은행<select class="input" name="bank">${BANKS.map((b) => `<option value="${b.id}" ${b.id === a.bank ? "selected" : ""}>${b.name}</option>`).join("")}</select></label>
            <label class="field">시작 잔액 <span class="muted">(파일 잔액이 없을 때)</span><input class="input" name="opening" inputmode="numeric" value="${a.opening_balance ?? 0}"></label>
            ${hasFileBal(a.id) ? "" : `<label class="field">지금 실제 잔액<input class="input" name="real" inputmode="numeric" placeholder="은행 앱의 지금 잔액"></label>`}
            <label class="field full">적금·예금 입금 이름 <span class="muted">(비우면 일반 계좌)</span><input class="input" name="match" value="${esc(a.saving_match ?? "")}" placeholder="예: 청년미래적금"></label>
            <div class="add-as"><button class="btn primary sm" type="submit">저장</button></div>
          </form></details>
      </li>`;
    }).join("")}</ul>
    <form class="paper acc-add" id="acc-add">
      <h3>계좌 추가</h3>
      <div class="grid2">
        <label class="field">은행<select class="input" name="bank">${BANKS.map((b) => `<option value="${b.id}">${b.name}</option>`).join("")}</select></label>
        <label class="field">이름<input class="input" name="name" placeholder="예: 하나 월급통장" required></label>
        <label class="field">시작 잔액<input class="input" name="opening" inputmode="numeric" value="0"></label>
      </div>
      <div><button class="btn outline" type="submit">추가</button></div>
    </form>`);
  $$(".accounts li[data-id]").forEach((li) => {
    const a = accOf(li.dataset.id);
    $(".acc-edit", li).onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      let opening = parseAmount(f.opening.value) ?? 0;
      // 실제 잔액을 적으면: 지금 계산된 잔액과의 차이만큼 시작 잔액을 옮겨 맞춤 (기록 전부터 있던 돈)
      const real = f.real?.value.trim() ? parseAmount(f.real.value.replace(/[^\d-]/g, "")) : null;
      if (real != null) opening = (a.opening_balance ?? 0) + (real - accountBalance(a, all, base.categories));
      await sb.from("money_accounts").update({ name: f.name.value.trim(), bank: f.bank.value, opening_balance: opening, saving_match: f.match.value.trim() || null }).eq("id", a.id);
      toast(real != null ? `잔액을 ${won(real)}으로 맞췄어요` : "저장했습니다"); rerender();
    };
    $("[data-del]", li).onclick = async () => {
      const n = all.filter((t) => t.account_id === a.id).length;
      if (!confirm(`'${a.name}' 계좌를 지우시겠습니까?${n ? `\n이 계좌의 내역 ${n}건도 모두 지워지고 되돌릴 수 없습니다.` : ""}`)) return;
      const { error } = await sb.from("money_accounts").delete().eq("id", a.id);
      if (error) { toast("지우지 못했습니다. 다시 해 주십시오.", "error"); return; }
      toast(`'${a.name}' 계좌를 지웠어요`); rerender();
    };
  });
  $("#acc-add").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const { error } = await sb.from("money_accounts").insert({ bank: f.bank.value, name: f.name.value.trim(), opening_balance: parseAmount(f.opening.value) ?? 0, sort: base.accounts.length });
    if (error) { toast("추가하지 못했습니다.", "error"); return; }
    toast("계좌를 추가했습니다"); rerender();
  };
}

/* ---------- 세이프박스 (통장 안의 저금통) ---------- */
/** 계좌 화면의 갈래 단추. cur 는 "" (통장) 또는 "safebox" */
const accTabs = (cur) => `<nav class="acc-tabs">
  <a class="${cur ? "" : "on"}" href="#/accounts"${cur ? "" : ' aria-current="page"'}>통장</a>
  <a class="${cur === "safebox" ? "on" : ""}" href="#/accounts?t=safebox"${cur === "safebox" ? ' aria-current="page"' : ""}>세이프박스</a>
</nav>`;

async function renderSafebox() {
  document.title = "세이프박스 — $TDL";
  app.innerHTML = shell("/accounts", loading());
  bindShell();
  const all = await selectAll(() => sb.from("money_transactions").select("id, account_id, amount, occurred_at, kind, place, tx_type, memo, planned"));
  const rows = safeboxRows(all);
  const byAcc = safeboxByAccount(all);
  const interest = safeboxInterestRows(all);
  const interestSum = safeboxInterestTotal(all);
  const d = (x) => kstDay(x).replaceAll("-", ".").slice(5);
  const accName = (id) => accOf(id)?.name ?? "(지운 계좌)";
  fill(`${accTabs("safebox")}
    <p class="total-balance"><span class="muted">세이프박스에 모인 돈</span><b>${won(safeboxBalance(all))}</b> </p>
    ${interest.length ? `<section class="paper sbox-int">
      <div class="section-head"><h3>이자로 받은 돈</h3><b class="in">${won(interestSum)}</b></div>
      <p class="muted small">${interest.length}건 · 마지막 ${kstDay(interest[0].occurred_at).replaceAll("-", ".")} · 수입으로 셈합니다</p>
    </section>` : ""}

    ${byAcc.length ? `<ul class="accounts sbox-accs">${byAcc.map((x) => `<li class="paper">
      <div class="acc-head"><span class="bank b-${accOf(x.account_id)?.bank ?? "cash"}">${esc(BANKS.find((b) => b.id === accOf(x.account_id)?.bank)?.name ?? "")}</span><b>${esc(accName(x.account_id))}</b></div>
      <p class="acc-bal">${won(x.amount)}</p>
      <p class="muted small">오간 내역 ${x.count}건 · 마지막 ${kstDay(x.last).replaceAll("-", ".")}</p>
    </li>`).join("")}</ul>` : ""}
    ${rows.length ? `<section class="paper sbox-list">
      <div class="section-head"><h3>오간 내역</h3><span class="muted small">${rows.length}건</span></div>
      <ul class="sbox-rows">${rows.map((t) => `<li>
        <span class="sbox-d">${d(t.occurred_at)}</span>
        <span class="sbox-p">${esc(accName(t.account_id))}</span>
        <b class="${t.amount < 0 ? "in" : "out"}">${t.amount < 0 ? `넣음 ${won(-t.amount)}` : `꺼냄 ${won(t.amount)}`}</b>
      </li>`).join("")}</ul>
    </section>` : `<p class="empty-hint">아직 세이프박스로 오간 내역이 없습니다.</p>`}`);
}

/* ---------- 적금 계산 ---------- */
const isSavingAcc = (a) => !!(a.saving_plan || a.saving_match || /적금|예금|저축/.test(a.name));

async function renderSaving(params) {
  const a = accOf(params.get("a"));
  if (!a) return go("#/accounts", true);
  document.title = `${a.name} 적금 계산 — $TDL`;
  app.innerHTML = shell("/accounts", loading());
  bindShell();
  const all = await selectAll(() => sb.from("money_transactions").select("*"));
  // 이 계좌로 들어온 돈: 계좌의 + 내역(넣는 계좌로 저장한 저축 등) + 이름으로 잡힌 다른 통장의 저축
  const deposits = [
    ...all.filter((t) => t.account_id === a.id && t.amount > 0 && t.kind !== "cancel" && t.kind !== "carry").map((t) => ({ date: kstDay(t.occurred_at), amount: t.amount, planned: !!t.planned, tx: t })),
    ...savingDeposits(a, all, base.categories).map((t) => ({ date: kstDay(t.occurred_at), amount: -t.amount, tx: t })),
  ];
  const today = kstDay(new Date().toISOString());
  const plan = { start: deposits.map((d) => d.date).sort()[0] ?? today, months: 36, rate: 5, match: 6, ...(a.saving_plan ?? {}) };
  const r = savingPlan(plan, deposits, today);
  const w = (n) => won(Math.round(n));
  const d = (x) => x.replaceAll("-", ".");
  fill(`<p><a class="btn ghost sm" href="#/accounts">← 계좌</a></p>
    <section class="paper saving-head">
      <div class="section-head"><h3>${esc(a.name)} 적금 계산</h3><span class="muted small">가입 ${d(plan.start)} · 만기 ${d(r.maturity)}</span></div>
      <div class="saving-cards">
        <div><span>지금까지 적립</span><b>${w(r.now.total)}</b>
          <small>원금 ${w(r.now.principal)} · 기여금 ${w(r.now.match)} · 이자 ${w(r.now.interest)}</small></div>
        <div><span>만기 때 (${d(r.maturity)}) – 지금까지 넣은 돈${r.rows.some((x) => x.marked) ? "과 예정 내역" : ""} 기준</span><b>${w(r.end.total)}</b>
          <small>원금 ${w(r.end.principal)} · 기여금 ${w(r.end.match)} · 원금이자 ${w(r.end.interest)} · 기여금이자 ${w(r.end.matchInterest)}</small></div>
      </div>
      ${a.saving_plan ? "" : '<p class="muted small">아래에서 내 가입 조건을 먼저 저장해 주십시오</p>'}
    </section>
    <details class="paper saving-set" ${a.saving_plan ? "" : "open"}><summary><b>가입 조건</b> <span class="muted small">금리 ${plan.rate}% · 기여금 ${plan.match}%</span></summary>
      <form id="plan-form" class="grid2">
        <label class="field">가입일<input class="input" type="date" name="start" value="${plan.start}" required></label>
        <label class="field">기간 (개월)<input class="input" name="months" inputmode="numeric" value="${plan.months}" required></label>
        <label class="field">적금 금리 (%)<input class="input" name="rate" inputmode="decimal" value="${plan.rate}" required></label>
        <label class="field">기여금 비율 (%) <span class="muted">일반형 6, 우대형 12</span><input class="input" name="match" inputmode="decimal" value="${plan.match}" required></label>
        <div class="add-as"><button class="btn primary sm" type="submit">저장</button></div>
      </form></details>
    <form class="paper saving-add" id="dep-add">
      <div class="section-head"><h3>입금 추가</h3> </div>
      <div class="grid2">
        <label class="field">입금일<input class="input" type="date" name="date" value="${today}" required></label>
        <label class="field">금액<input class="input" name="amount" inputmode="numeric" value="${r.rows.length ? Math.round(r.rows.at(-1).amount).toLocaleString("ko-KR") : ""}" placeholder="500,000" required></label>
        <label class="field">돈이 나간 통장<select class="input" name="from"><option value="">기록 안 함 (이 적금에만 넣음)</option>${base.accounts.filter((x) => x.id !== a.id).map((x) => `<option value="${x.id}" ${remember(`money-saving-from-${a.id}`) === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
        <label class="check"><input type="checkbox" name="planned"> 예정 내역 <span class="muted small">(아직 안 넣음)</span></label>
      </div>
      <div class="actions"><button class="btn primary" type="submit">추가</button></div>
    </form>
    <section class="paper saving-table">
      <div class="section-head"><h3>입금 내역</h3><span class="muted small">흐린 줄은 예정 내역</span></div>
      <div class="table-scroll"><table class="import-table">
        <thead><tr><th>입금일</th><th class="r">입금액</th><th>기여금 적립일</th><th class="r">기여금</th><th class="r">원금이자</th><th class="r">기여금이자</th><th class="r">합계</th></tr></thead>
        <tbody>${r.rows.map((x, i) => `<tr class="dep ${x.planned ? "planned" : ""}" data-i="${i}" title="눌러서 고치거나 지우기"><td data-l="입금일">${d(x.date)}${x.planned ? " <small>예정 내역</small>" : ""}</td><td class="r" data-l="입금액">${w(x.amount)}</td><td data-l="기여금 적립일">${d(x.matchDate)}</td><td class="r" data-l="기여금">${w(x.matchAmt)}</td><td class="r" data-l="원금이자">${w(x.interest)}</td><td class="r" data-l="기여금이자">${w(x.matchInterest)}</td><td class="r sum" data-l="합계"><b>${w(x.amount + x.matchAmt + x.interest + x.matchInterest)}</b></td></tr>`).join("")}</tbody>
        <tfoot><tr><td>합계</td><td class="r" data-l="입금액">${w(r.end.principal)}</td><td class="empty"></td><td class="r" data-l="기여금">${w(r.end.match)}</td><td class="r" data-l="원금이자">${w(r.end.interest)}</td><td class="r" data-l="기여금이자">${w(r.end.matchInterest)}</td><td class="r sum" data-l="합계">${w(r.end.total)}</td></tr></tfoot>
      </table></div>
      <p class="muted small">단리로 계산한 예상치입니다. 실제 금액은 은행 안내를 확인해 주십시오.</p>
    </section>`);
  $$("tr.dep").forEach((tr) => tr.onclick = () => { const t = r.rows[Number(tr.dataset.i)].tx; if (t) txDialog(t); });
  $("[name=amount]", $("#dep-add")).addEventListener("input", (e) => { const n = parseAmount(e.target.value.replace(/[^\d]/g, "")); e.target.value = n ? n.toLocaleString("ko-KR") : ""; });
  $("#dep-add").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const n = parseAmount(f.amount.value.replace(/[^\d]/g, ""));
    if (!n) { toast("금액을 넣어 주십시오.", "error"); return; }
    const at = new Date(Date.parse(`${f.date.value}T09:00:00+09:00`)).toISOString();
    const planned = f.planned.checked, from = f.from.value;
    const cat = base.categories.find((c) => c.kind === "saving" && normalizePlace(a.name).includes(normalizePlace(c.name)))?.id
      ?? base.categories.find((c) => c.kind === "saving")?.id ?? null;
    remember(`money-saving-from-${a.id}`, from);
    f.querySelector("[type=submit]").disabled = true;
    let error;
    if (from) {
      const pair_id = crypto.randomUUID();
      ({ error } = await sb.from("money_transactions").insert([
        { account_id: from, occurred_at: at, amount: -n, kind: "saving", category_id: cat, place: a.name, memo: "", pair_id, planned },
        { account_id: a.id, occurred_at: at, amount: n, kind: "saving", category_id: cat, place: accOf(from)?.name ?? "", memo: "", pair_id, planned },
      ]));
    } else {
      ({ error } = await sb.from("money_transactions").insert({ account_id: a.id, occurred_at: at, amount: n, kind: "saving", category_id: cat, place: "직접 입금", memo: "", planned }));
    }
    if (error) { f.querySelector("[type=submit]").disabled = false; toast("넣지 못했습니다.", "error"); return; }
    toast(`${planned ? "예정 " : ""}입금 ${won(n)} 넣었어요`); rerender();
  };
  $("#plan-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const num = (v) => Number(String(v).replace(/[^\d.]/g, ""));
    const next = { start: f.start.value, months: Math.max(1, Math.round(num(f.months.value))), rate: num(f.rate.value), match: num(f.match.value) };
    const { error } = await sb.from("money_accounts").update({ saving_plan: next }).eq("id", a.id);
    if (error) { toast("저장하지 못했습니다.", "error"); return; }
    a.saving_plan = next;
    toast("가입 조건을 저장했습니다"); rerender();
  };
}

/* ---------- 부채 (빌린 돈과 상환 기록) ---------- */
async function renderDebts() {
  document.title = "부채 — $TDL";
  app.innerHTML = shell("/debts", loading());
  bindShell();
  const [d, p, all] = await Promise.all([
    sb.from("money_debts").select("*").order("sort").order("created_at"),
    sb.from("money_debt_payments").select("*").order("paid_on"),
    // 후보를 찾으려면 거래를 두루 봐야 한다 (첫 화면과 같은 것을 본다).
    // 여기서 터지면 부채 화면이 통째로 안 그려지므로 빈 배열로 떨어뜨린다
    loadDebtTxs().catch(() => null),
  ]);
  if (d.error || p.error) { fill('<div class="paper notice"><h2>부채 표가 아직 없습니다</h2><p>money.sql의 부채 부분을 실행해 주십시오.</p></div>'); return; }
  const debts = d.data ?? [], pays = p.data ?? [], txs = all ?? [];
  const txLoadFailed = all === null;
  const today = kstDay(new Date().toISOString());
  const st = new Map(debts.map((x) => [x.id, debtStatus(x, debtPayments(x, pays, txs), today, txs)]));
  const skipped = new Set(JSON.parse(remember("money-debt-skip") ?? "[]"));
  const cands = debtCandidates(txs, debts).filter((g) => !skipped.has(g.key));
  const excluded = new Map(debts.map((x) => [x.id, debtExcluded(x, txs)]));
  const open = debts.filter((x) => !x.closed), closed = debts.filter((x) => x.closed);
  const totalLeft = open.reduce((s, x) => s + st.get(x.id).remaining, 0);
  const monthPaid = debts.reduce((s, x) => s + st.get(x.id).thisMonth, 0);
  const dd = (x) => x.replaceAll("-", ".");
  const dday = (due) => { const n = Math.round((Date.parse(due) - Date.parse(today)) / 86400000); return n > 0 ? `D-${n}` : n === 0 ? "D-day" : `${-n}일 지남`; };
  const accOptions = (sel = "") => `<option value="">기록 안 함</option>${base.accounts.map((a) => `<option value="${a.id}" ${a.id === sel ? "selected" : ""}>${esc(a.name)}</option>`).join("")}`;
  const lastAcc = remember("money-debt-account") ?? "";
  const card = (x) => {
    const r = st.get(x.id);
    return `<li class="paper debt" data-id="${x.id}">
      <div class="acc-head"><b>${esc(x.name)}</b>${x.lender ? `<span class="muted small">${esc(x.lender)}</span>` : ""}${x.closed ? '<span class="tag">다 갚음</span>' : ""}</div>
      <p class="acc-bal">${won(r.remaining)} <small class="muted">남음</small></p>
      <div class="meter debt-meter"><span style="width:${Math.round(r.ratio * 100)}%"></span></div>
      <p class="muted small">빌린 ${won(r.borrowed)}${r.fromTxs ? ' <span class="muted">(거래내역)</span>' : ""} 중 ${won(r.paidPrincipal)} 갚음 (${Math.round(r.ratio * 100)}%)${r.paidInterest ? ` · 이자 ${won(r.paidInterest)}` : ""}${x.rate ? ` · 연 ${x.rate}%` : ""}</p>${
        r.fromTxs && Number(x.principal) !== r.borrowed
          ? `<p class="muted small">적어 둔 원금은 ${won(Number(x.principal))}입니다. 거래내역에서 잡힌 ${won(r.borrowed)}을 씁니다.</p>` : ""}
      ${(() => {
        const auto = r.payments.filter((q) => q.auto);
        const picked = auto.filter((q) => q.picked).length, dropped = excluded.get(x.id)?.length ?? 0;
        if (!auto.length && !dropped) return "";
        const bits = [];
        if (x.match) bits.push(`<b>${esc(x.match)}</b> 로 나간 돈 ${auto.length - picked}건`);
        if (picked) bits.push(`내가 넣은 ${picked}건`);
        if (dropped) bits.push(`뺀 ${dropped}건`);
        return `<p class="muted small auto-note">거래내역에서 ${bits.join(" · ")}</p>`;
      })()}
      ${(() => {
        // 빌린 돈이 들어온 거래. 은행 파일은 이걸 수입으로 분류하기 쉬운데,
        // 빌린 돈은 수입이 아니라 갚아야 할 돈이라 수입 합계에 들어가면 안 된다
        const got = debtBorrowings(x, txs);
        if (!got.length) return "";
        const sum = got.reduce((a, g) => a + g.amount, 0);
        const asIncome = got.filter((g) => g.kind === "income");
        return `<p class="muted small auto-note">거래내역에서 <b>들어온 돈</b> ${got.length}건 · ${won(sum)}
            <span class="muted">(${got.map((g) => dd(g.on)).join(", ")})</span></p>
          ${asIncome.length ? `<p class="borrow-warn">그중 ${asIncome.length}건이 <b>수입</b>으로 잡혀 있습니다.
            빌린 돈은 수입이 아니라서, 그 달 수입 합계가 ${won(asIncome.reduce((a, g) => a + g.amount, 0))} 부풉니다.
            <button class="btn ghost sm" type="button" data-borrow="${x.id}">이체로 바꾸기</button></p>` : ""}`;
      })()}
      <p class="muted small">${x.due_on ? `만기 ${dd(x.due_on)} (${dday(x.due_on)})` : "만기 없음"}${r.payoffMonth && !x.closed ? ` · 지금 속도면 ${r.payoffMonth.replace("-", "년 ")}월에 다 갚아요` : ""}${r.last ? ` · 마지막 상환 ${dd(r.last.paid_on)}` : ""}</p>
      ${x.closed ? "" : `<form class="pay-add grid2">
        <label class="field">상환일<input class="input" type="date" name="date" value="${today}" required></label>
        <label class="field">상환액<input class="input money" name="amount" inputmode="numeric" placeholder="0" required></label>
        <label class="field">그중 이자 <span class="muted">(없으면 비움)</span><input class="input money" name="interest" inputmode="numeric" placeholder="0"></label>
        <label class="field">돈이 나간 계좌<select class="input" name="acc">${accOptions(lastAcc)}</select></label>
        <div class="add-as"><button class="btn primary sm" type="submit">상환 기록</button></div>
      </form>`}
      <details class="debt-txs"><summary class="small">이 부채로 잡힌 거래 ${r.payments.filter((q) => q.auto).length}건 · 넣고 빼기</summary>
        ${r.payments.filter((q) => q.auto).length ? `<ul class="pick-list">${r.payments.filter((q) => q.auto).map((q) => `<li>
          <span class="pick-day">${dd(q.paid_on)}</span><span class="pick-place">${esc(q.memo)}</span>
          <b>${won(q.amount)}</b>${q.picked ? '<span class="tag sm">내가 넣음</span>' : ""}
          <button class="btn ghost sm" type="button" data-pick-out="${q.tx_id}">빼기</button></li>`).join("")}</ul>`
          : '<p class="muted small">자동으로 잡힌 거래가 없습니다. 아래에서 찾아 넣으십시오.</p>'}
        ${excluded.get(x.id)?.length ? `<p class="muted small">뺀 거래 ${excluded.get(x.id).length}건</p>
          <ul class="pick-list out">${excluded.get(x.id).map((t) => `<li>
            <span class="pick-day">${dd(kstDay(t.occurred_at))}</span><span class="pick-place">${esc(t.place ?? "")}</span>
            <b>${won(-t.amount)}</b>
            <button class="btn ghost sm" type="button" data-pick-in="${t.id}">다시 넣기</button></li>`).join("")}</ul>` : ""}
        <form class="pick-find" data-pick-find>
          <label class="field full">거래를 찾아 넣기
            <input class="input" name="q" placeholder="곳 이름 두 글자 이상" autocomplete="off"></label>
          <div class="pick-found"></div>
        </form>
      </details>
      <details><summary class="small">상환 기록 ${r.payments.length}건 · 고치기</summary>
        ${r.payments.length ? `<ul class="pay-list">${[...r.payments].reverse().map((q) => `<li><span>${dd(q.paid_on)}</span><b>${won(q.amount)}</b>${q.interest ? `<small class="muted">이자 ${won(q.interest)}</small>` : ""}${q.auto ? '<small class="muted">· 거래내역에서</small>' : q.tx_id ? '<small class="muted">· 계좌 반영</small>' : ""}${q.auto ? "" : `<button class="btn ghost sm danger" type="button" data-pay-del="${q.id}">지우기</button>`}</li>`).join("")}</ul>` : '<p class="muted small">아직 상환 기록이 없습니다.</p>'}
        <form class="debt-edit grid2">
          <label class="field">이름<input class="input" name="name" value="${esc(x.name)}" required></label>
          <label class="field">빌린 곳<input class="input" name="lender" value="${esc(x.lender)}"></label>
          <label class="field">원금 <span class="muted">(들어온 돈이 거래내역에 잡히면 그 합계를 씁니다)</span><input class="input money" name="principal" inputmode="numeric" value="${Number(x.principal).toLocaleString("ko-KR")}" required></label>
          <label class="field">연 이율 (%)<input class="input" name="rate" inputmode="decimal" value="${x.rate ?? ""}"></label>
          <label class="field">빌린 날<input class="input" type="date" name="started" value="${x.started_on ?? ""}"></label>
          <label class="field">만기<input class="input" type="date" name="due" value="${x.due_on ?? ""}"></label>
          <label class="field full">거래내역에서 자동으로 붙일 곳 <span class="muted">(비우면 손으로 적은 것만)</span>
            <input class="input" name="match" value="${esc(x.match ?? "")}" placeholder="예: 한국장학재단"></label>
          <label class="field full">메모<input class="input" name="memo" value="${esc(x.memo)}"></label>
          <div class="add-as"><button class="btn primary sm" type="submit">저장</button><button class="btn outline sm" type="button" data-close>${x.closed ? "다시 갚는 중으로" : "다 갚음으로 표시"}</button><button class="btn ghost sm danger" type="button" data-debt-del>부채 삭제</button></div>
        </form>
      </details>
    </li>`;
  };
  fill(`<p class="total-balance"><span class="muted">남은 부채</span><b>${won(totalLeft)}</b>${monthPaid ? `<span class="planned-note small">이번 달 상환 ${won(monthPaid)}</span>` : ""}</p>
    <section class="paper debt-cands">
      <div class="section-head"><h3>거래내역에서 찾기</h3> </div>
      ${txLoadFailed ? '<p class="muted small">거래내역을 읽지 못했습니다. 잠시 뒤 다시 열어 보십시오.</p>' : ""}
      ${cands.length ? "" : `<p class="muted small">부채 같아 보이는 곳을 못 찾았습니다.</p>`}
      <form class="cand-find" id="cand-find">
        <label class="field full">곳 이름으로 직접 찾기
          <input class="input" name="q" placeholder="예: 한국장학재단, 국민은행, 엄마" autocomplete="off"></label>
        <div id="cand-found"></div>
      </form>
      ${cands.length ? `<ul class="cand-list">${cands.slice(0, 6).map((g, i) => `<li data-cand="${i}">
        <div class="cand-head"><b>${esc(g.place)}</b><span class="muted small">${g.first.replaceAll("-", ".")} ~ ${g.last.replaceAll("-", ".")}</span></div>
        <p class="muted small">${g.payCount ? `${g.payCount}번 나감 · 모두 ${won(g.out)}${g.monthly ? ` · 달마다 ${won(g.monthly)}쯤` : ""}` : ""}${g.borrowed ? `${g.payCount ? " · " : ""}들어온 돈 ${won(g.borrowed)}` : ""}</p>
        <form class="cand-add">
          <label class="field">이름<input class="input" name="name" value="${esc(g.place)}" required></label>
          <label class="field">원금 <span class="muted">${g.borrowed ? "(들어온 돈으로 채웠습니다)" : "(빌린 금액)"}</span>
            <input class="input money" name="principal" inputmode="numeric" value="${g.borrowed ? Number(g.borrowed).toLocaleString("ko-KR") : ""}" placeholder="0" required></label>
          <div class="add-as"><button class="btn primary sm" type="submit">부채로 등록</button>
            <button class="btn ghost sm" type="button" data-cand-skip>아닙니다</button></div>
        </form>
      </li>`).join("")}</ul>` : ""}
    </section>

    ${open.length ? `<ul class="accounts debts">${open.map(card).join("")}</ul>` : '<p class="empty">갚고 있는 부채가 없습니다.</p>'}
    ${closed.length ? `<details class="closed-debts"><summary class="small">다 갚은 부채 ${closed.length}건</summary><ul class="accounts debts">${closed.map(card).join("")}</ul></details>` : ""}
    <form class="paper acc-add" id="debt-add">
      <h3>부채 추가</h3>
      <div class="grid2">
        <label class="field">이름<input class="input" name="name" placeholder="예: 학자금대출, 친구에게 빌린 돈" required></label>
        <label class="field">빌린 곳<input class="input" name="lender" placeholder="예: 한국장학재단"></label>
        <label class="field">원금<input class="input money" name="principal" inputmode="numeric" placeholder="0" required></label>
        <label class="field">연 이율 (%) <span class="muted">(선택)</span><input class="input" name="rate" inputmode="decimal"></label>
        <label class="field">빌린 날 <span class="muted">(선택)</span><input class="input" type="date" name="started"></label>
        <label class="field">만기 <span class="muted">(선택)</span><input class="input" type="date" name="due"></label>
      </div>
      <div><button class="btn outline" type="submit">추가</button></div>
    </form>`);
  const num = (v) => parseAmount(String(v ?? "").replace(/[^\d]/g, ""));
  $$("input.money").forEach((el) => el.addEventListener("input", () => { const n = num(el.value); el.value = n ? n.toLocaleString("ko-KR") : ""; }));
  const fields = (f) => ({ name: f.name.value.trim(), lender: f.lender.value.trim(), principal: num(f.principal.value), rate: f.rate.value.trim() ? Number(f.rate.value) : null, started_on: f.started.value || null, due_on: f.due.value || null, match: f.match ? (f.match.value.trim() || null) : null });
  // 빌린 돈으로 들어온 거래를 이체로 바꾼다. 잔액은 그대로 두고 수입 합계에서만 뺀다
  $$("[data-borrow]").forEach((btn) => btn.onclick = async () => {
    const x = debts.find((d) => d.id === btn.dataset.borrow);
    const got = debtBorrowings(x, txs).filter((g) => g.kind === "income");
    if (!got.length) return;
    if (!confirm(`'${x.name}' 으로 들어온 ${got.length}건을 이체로 바꾸시겠습니까?\n`
      + `잔액은 그대로이고 수입 합계에서만 빠집니다.`)) return;
    btn.disabled = true;
    const { error } = await sb.from("money_transactions").update({ kind: "transfer" })
      .in("id", got.map((g) => g.tx_id));
    if (error) { btn.disabled = false; toast("바꾸지 못했습니다.", "error"); return; }
    toast(`${got.length}건을 이체로 바꿨어요`); rerender();
  });

  // 곳 이름으로 직접 찾기. 내가 고른 단서 낱말에 안 걸리는 부채를 위해 둔다.
  // 찾은 거래를 그대로 보여 주고, 그 말을 match 로 걸어 부채로 등록할 수 있다.
  const findBox = $("#cand-find");
  if (findBox) {
    const out = $("#cand-found");
    const draw = () => {
      const q = findBox.q.value.trim();
      if (q.length < 2) { out.innerHTML = ""; return; }
      const key = normalizePlace(q);
      const hit = txs.filter((t) => !t.planned && debtText(t).includes(key));
      const outs = hit.filter((t) => t.amount < 0), ins = hit.filter((t) => t.amount > 0);
      if (!hit.length) { out.innerHTML = `<p class="muted small">'${esc(q)}' 이 든 거래가 없습니다.</p>`; return; }
      const days = hit.map((t) => kstDay(t.occurred_at)).sort();
      const sumOut = outs.reduce((a, t) => a - t.amount, 0), sumIn = ins.reduce((a, t) => a + t.amount, 0);
      out.innerHTML = `<p class="muted small">${hit.length}건 · ${days[0].replaceAll("-", ".")} ~ ${days[days.length - 1].replaceAll("-", ".")}
          ${outs.length ? ` · 나간 돈 ${won(sumOut)}` : ""}${ins.length ? ` · 들어온 돈 ${won(sumIn)}` : ""}</p>
        <ul class="cand-txs">${hit.slice(-5).reverse().map((t) => `<li><span>${kstDay(t.occurred_at).replaceAll("-", ".")}</span>
          <span class="cand-place">${esc(t.place)}</span><b class="${t.amount < 0 ? "" : "income"}">${signedWon(t.amount)}</b></li>`).join("")}</ul>
        <div class="grid2">
          <label class="field">이름<input class="input" name="name" value="${esc(q)}"></label>
          <label class="field">원금<input class="input money" name="principal" inputmode="numeric" value="${sumIn ? sumIn.toLocaleString("ko-KR") : ""}" placeholder="0"></label>
        </div>
        <div class="add-as"><button class="btn primary sm" type="submit">이 말로 부채 등록</button></div>`;
      $$("input.money", out).forEach((el) => el.addEventListener("input", () => { const n = num(el.value); el.value = n ? n.toLocaleString("ko-KR") : ""; }));
    };
    findBox.q.addEventListener("input", draw);
    findBox.onsubmit = async (e) => {
      e.preventDefault();
      const q = findBox.q.value.trim();
      const name = out.querySelector("[name=name]")?.value.trim() || q;
      const principal = num(out.querySelector("[name=principal]")?.value);
      if (!q || !principal) { toast("원금을 넣어 주십시오.", "error"); return; }
      const { error } = await sb.from("money_debts").insert({ name, lender: "", principal, match: q, sort: debts.length });
      if (error) { toast("등록하지 못했습니다.", "error"); return; }
      toast(`'${name}' 을 등록했습니다. 지난 상환도 함께 붙었어요`); rerender();
    };
  }

  // 후보를 눌러 등록하면, 그 곳 이름을 match 로 걸어 둔다.
  // 그러면 과거 상환까지 거래내역에서 저절로 붙는다.
  $$(".cand-list li[data-cand]").forEach((li) => {
    const g = cands[Number(li.dataset.cand)];
    $("[data-cand-skip]", li).onclick = () => {
      const skipped = new Set(JSON.parse(remember("money-debt-skip") ?? "[]"));
      skipped.add(g.key);
      remember("money-debt-skip", JSON.stringify([...skipped]));
      li.remove();
    };
    $(".cand-add", li).onsubmit = async (e) => {
      e.preventDefault();
      const f = e.target;
      const principal = num(f.principal.value);
      if (!principal) { toast("원금을 넣어 주십시오.", "error"); return; }
      const { error } = await sb.from("money_debts").insert({
        name: f.name.value.trim(), lender: "", principal,
        match: g.place, started_on: g.borrowed ? g.first : null, sort: debts.length,
      });
      if (error) { toast("등록하지 못했습니다.", "error"); return; }
      toast(`'${f.name.value.trim()}' 을 등록했습니다. 지난 상환도 함께 붙었어요`); rerender();
    };
  });

  $("#debt-add").onsubmit = async (e) => {
    e.preventDefault();
    const row = fields(e.target);
    if (!row.principal) { toast("원금을 넣어 주십시오.", "error"); return; }
    const { error } = await sb.from("money_debts").insert({ ...row, sort: debts.length });
    if (error) { toast("추가하지 못했습니다.", "error"); return; }
    toast("부채를 추가했습니다"); rerender();
  };
  $$("li.debt").forEach((li) => {
    const x = debts.find((y) => y.id === li.dataset.id);
    const pf = $(".pay-add", li);
    if (pf) pf.onsubmit = async (e) => {
      e.preventDefault();
      const amount = num(pf.amount.value), interest = num(pf.interest.value) ?? 0, acc = pf.acc.value;
      if (!amount) { toast("상환액을 넣어 주십시오.", "error"); return; }
      if (interest > amount) { toast("이자가 상환액보다 클 수 없습니다.", "error"); return; }
      pf.querySelector("[type=submit]").disabled = true;
      remember("money-debt-account", acc);
      let tx_id = null;
      if (acc) {
        // 계좌에서 나간 돈: 지출 합계에는 안 넣고 잔액에서만 빠지도록 이체로 기록
        const { data, error } = await sb.from("money_transactions").insert({ account_id: acc, occurred_at: new Date(Date.parse(`${pf.date.value}T09:00:00+09:00`)).toISOString(), amount: -amount, kind: "transfer", place: `부채 상환 · ${x.name}`, memo: interest ? `이자 ${won(interest)} 포함` : "" }).select("id").single();
        if (error) { pf.querySelector("[type=submit]").disabled = false; toast("계좌에 넣지 못했습니다.", "error"); return; }
        tx_id = data?.id ?? null;
      }
      const { error } = await sb.from("money_debt_payments").insert({ debt_id: x.id, paid_on: pf.date.value, amount, interest, tx_id });
      if (error) { pf.querySelector("[type=submit]").disabled = false; toast("기록하지 못했습니다.", "error"); return; }
      const left = st.get(x.id).remaining - (amount - interest);
      if (left <= 0) await sb.from("money_debts").update({ closed: true }).eq("id", x.id);
      toast(left <= 0 ? `'${x.name}' 다 갚았습니다!` : `상환 ${won(amount)} 기록했어요`); rerender();
    };
    $$("[data-pay-del]", li).forEach((b) => b.onclick = async () => {
      const q = pays.find((y) => y.id === b.dataset.payDel);
      if (!confirm(`${dd(q.paid_on)} 상환 ${won(q.amount)}을 지우시겠습니까?${q.tx_id ? "\n계좌에 넣은 내역도 함께 지워집니다." : ""}`)) return;
      await sb.from("money_debt_payments").delete().eq("id", q.id);
      if (q.tx_id) await sb.from("money_transactions").delete().eq("id", q.tx_id);
      if (x.closed && st.get(x.id).remaining + (q.amount - q.interest) > 0) await sb.from("money_debts").update({ closed: false }).eq("id", x.id);
      toast("지웠습니다"); rerender();
    });
    $(".debt-edit", li).onsubmit = async (e) => {
      e.preventDefault();
      // fields() 는 tx_out·tx_in 을 건드리지 않는다. update 에 안 넣으면 그대로 남는다
      const row = { ...fields(e.target), memo: e.target.memo.value.trim() };
      if (!row.principal) { toast("원금을 넣어 주십시오.", "error"); return; }
      const { error } = await sb.from("money_debts").update(row).eq("id", x.id);
      if (error) { toast("저장하지 못했습니다.", "error"); return; }
      toast("저장했습니다"); rerender();
    };
    // 거래를 하나씩 넣고 빼기. 목록은 uuid 배열 두 칸(tx_out·tx_in)에 담는다
    const setPick = async (txId, where) => {
      const out = new Set(x.tx_out ?? []), inn = new Set(x.tx_in ?? []);
      if (where === "out") { out.add(txId); inn.delete(txId); }
      else { inn.add(txId); out.delete(txId); }
      const { error } = await sb.from("money_debts")
        .update({ tx_out: [...out], tx_in: [...inn] }).eq("id", x.id);
      if (error) { toast("저장하지 못했습니다.", "error"); return; }
      toast(where === "out" ? "뺐습니다" : "넣었습니다"); rerender();
    };
    $$("[data-pick-out]", li).forEach((btn) => btn.onclick = () => setPick(btn.dataset.pickOut, "out"));
    $$("[data-pick-in]", li).forEach((btn) => btn.onclick = () => setPick(btn.dataset.pickIn, "in"));

    const pick = $("[data-pick-find]", li);
    if (pick) {
      const box = $(".pick-found", pick);
      const mine = new Set(st.get(x.id).payments.map((q) => q.tx_id).filter(Boolean));
      pick.q.addEventListener("input", () => {
        const q = pick.q.value.trim();
        if (q.length < 2) { box.innerHTML = ""; return; }
        const key = normalizePlace(q);
        const hit = txs.filter((t) => !t.planned && t.amount < 0 && t.place
          && !mine.has(t.id) && normalizePlace(t.place).includes(key)).slice(-8).reverse();
        box.innerHTML = hit.length
          ? `<ul class="pick-list">${hit.map((t) => `<li><span class="pick-day">${dd(kstDay(t.occurred_at))}</span>
              <span class="pick-place">${esc(t.place)}</span><b>${won(-t.amount)}</b>
              <button class="btn outline sm" type="button" data-add-tx="${t.id}">넣기</button></li>`).join("")}</ul>`
          : `<p class="muted small">'${esc(q)}' 이 든 거래가 없습니다 (이미 잡힌 것은 빼고 봅니다).</p>`;
        $$("[data-add-tx]", box).forEach((btn) => btn.onclick = () => setPick(btn.dataset.addTx, "in"));
      });
      pick.onsubmit = (e) => e.preventDefault();
    }

    $("[data-close]", li).onclick = async () => { await sb.from("money_debts").update({ closed: !x.closed }).eq("id", x.id); rerender(); };
    $("[data-debt-del]", li).onclick = async () => {
      if (!confirm(`'${x.name}' 부채를 지우시겠습니까? 상환 기록도 모두 지워집니다. (계좌에 넣은 상환 내역은 남습니다)`)) return;
      const { error } = await sb.from("money_debts").delete().eq("id", x.id);
      if (error) { toast("지우지 못했습니다.", "error"); return; }
      toast("지웠습니다"); rerender();
    };
  });
}

/* ---------- 예산·분류 ---------- */
async function renderBudget(params = new URLSearchParams()) {
  document.title = "예산·분류 — $TDL";
  app.innerHTML = shell("/budget", loading());
  bindShell();
  // 어느 달 예산을 고치는지. m 이 없으면 '기본'(모든 달에 적용)
  const bm = params.get("m") || "";
  const rowOf = (id) => base.budgets.find((b) => (b.category_id ?? null) === id && (b.month ?? "") === bm);
  // 그 달 것이 아직 없으면 기본 금액을 밑칸에 흐리게 보여 준다
  const baseOf = (id) => base.budgets.find((b) => (b.category_id ?? null) === id && !b.month)?.amount;
  const budgetOf = (id) => rowOf(id)?.amount ?? "";
  const fmt = (v) => (v ? Number(v).toLocaleString("ko-KR") : "");
  const ph = (id) => (bm && baseOf(id) ? `기본 ${fmt(baseOf(id))}` : "");
  const months = [-1, 0, 1, 2, 3].map((k) => shiftMonth(thisMonth(), k));
  fill(`<form class="paper budget-form" id="budget-form">
      <div class="section-head"><h3>${bm ? `${bm.replace("-", ".")} 예산` : "한 달 예산"}</h3>
        <span class="muted small">${bm ? "비우면 기본 예산" : "비우면 예산 없음"}</span></div>
      <div class="budget-months">
        <a class="${bm ? "" : "on"}" href="#/budget">기본</a>
        ${months.map((x) => `<a class="${bm === x ? "on" : ""}" href="#/budget?m=${x}">${x.replace("-", ".")}${base.budgets.some((b) => b.month === x) ? " ·" : ""}</a>`).join("")}
      </div>
      <label class="budget-row total"><span>전체 지출</span><span class="money-input"><input class="input" inputmode="numeric" data-b="" value="${fmt(budgetOf(null))}" placeholder="${ph(null) || "예: 800,000"}"><span>원</span></span></label>
      ${base.categories.filter((c) => c.kind === "expense").map((c) => `<label class="budget-row"><span><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>
        <span class="money-input"><input class="input" inputmode="numeric" data-b="${c.id}" value="${fmt(budgetOf(c.id))}" placeholder="${ph(c.id)}"><span>원</span></span></label>`).join("")}
      <p class="muted small" id="b-sum"></p>
      ${["income", "saving"].map((k) => `<div class="section-head goal-head"><h3>${k === "income" ? "한 달 수입 목표" : "한 달 저축 목표"}</h3> </div>
        ${base.categories.filter((c) => c.kind === k).map((c) => `<label class="budget-row"><span><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>
          <span class="money-input"><input class="input" inputmode="numeric" data-g="${c.id}" value="${fmt(budgetOf(c.id))}" placeholder="${ph(c.id)}"><span>원</span></span></label>`).join("") || '<p class="empty-hint">아래 분류에서 먼저 분류를 만들어 주십시오.</p>'}`).join("")}
      <div class="actions"><button class="btn primary" type="submit">예산·목표 저장</button></div>
    </form>

    <section class="paper fixed-manage" id="fixed">
      <div class="section-head"><h3>고정 수입·지출</h3> </div>
      ${base.recurring.length ? `<ul class="fixed-list">${base.recurring.map((r) => `<li data-r="${r.id}">
        <span class="tag ${r.kind}">${kindName(r.kind)}</span>
        <span class="fx-name"><b>${esc(r.name)}</b><span class="muted small">매월 ${r.day}일 · ${esc(accOf(r.account_id)?.name ?? "")} · ${esc(catOf(r.category_id)?.name ?? "분류 없음")} · ${r.start_month.replace("-", ".")}~${r.end_month ? r.end_month.replace("-", ".") : "계속"}</span></span>
        <span class="fx-amt ${r.kind}">${won(r.amount)}</span>
        <button class="btn ghost sm danger" type="button">그만두기</button></li>`).join("")}</ul>` : '<p class="empty-hint">아직 고정 항목이 없습니다.</p>'}
      <form class="fixed-add" id="fixed-add">
        <div class="grid2">
          <label class="field">이름<input class="input" name="name" placeholder="예: 용돈, 월세" required></label>
          <label class="field">종류<select class="input" name="kind"><option value="income">수입</option><option value="expense" selected>지출</option><option value="saving">저축</option></select></label>
          <label class="field">금액<input class="input" name="amount" inputmode="numeric" placeholder="예: 300,000" required></label>
          <label class="field">분류<select class="input" name="category"></select></label>
          <label class="field">계좌<select class="input" name="account">${base.accounts.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}</select></label>
          <label class="field">매월 며칠<input class="input" name="day" type="number" min="1" max="31" value="1" required></label>
          <label class="field">시작 월<input class="input" name="start" type="month" value="${thisMonth()}" required></label>
          <label class="field">끝 월 <span class="muted">(비우면 계속)</span><input class="input" name="end" type="month"></label>
        </div>
        <div><button class="btn outline" type="submit">고정 항목 추가</button></div>
      </form>
    </section>

    <section class="paper cats-manage">
      <div class="section-head"><h3>분류</h3> </div>
      ${KINDS.filter((k) => !["cancel", "carry"].includes(k.id)).map((k) => `<div class="cat-group" data-kind="${k.id}">
        <div class="cat-group-head"><h4>${k.name}</h4><button class="btn outline sm" type="button" data-cat-new aria-label="${k.name} 분류 추가">+ 추가</button></div>
        <div class="cat-add" hidden></div>
        <ul class="label-list">${base.categories.filter((c) => c.kind === k.id).map((c) => `<li data-id="${c.id}">
        <input type="color" value="${c.color}" aria-label="${esc(c.name)} 색"><input class="input" value="${esc(c.name)}" aria-label="분류 이름"><button class="btn primary sm" type="button" data-save hidden>저장</button><button class="btn ghost sm danger" type="button" data-del>삭제</button></li>`).join("")}</ul></div>`).join("")}
    </section>`);
  const sumDraw = () => {
    const parts = $$("[data-b]").filter((i) => i.dataset.b).reduce((s, i) => s + (parseAmount(i.value) ?? 0), 0);
    const total = parseAmount($('[data-b=""]').value) ?? 0;
    $("#b-sum").textContent = parts ? `분류별 예산 합계 ${won(parts)}${total ? (parts > total ? ` · 전체 예산보다 ${won(parts - total)} 많아요` : ` · 전체 예산 중 ${won(total - parts)}는 분류를 정하지 않은 돈`) : ""}` : "";
  };
  $$("[data-b]").forEach((i) => i.addEventListener("input", () => { const n = parseAmount(i.value.replace(/[^\d]/g, "")); i.value = n ? n.toLocaleString("ko-KR") : ""; sumDraw(); }));
  sumDraw();
  if (params.get("to") === "fixed") $("#fixed").scrollIntoView();
  $$("[data-g]").forEach((i) => i.addEventListener("input", () => { const n = parseAmount(i.value.replace(/[^\d]/g, "")); i.value = n ? n.toLocaleString("ko-KR") : ""; }));
  // 고정 항목: 종류에 맞는 분류만
  const fa = $("#fixed-add");
  const drawFixedCats = () => { fa.category.innerHTML = '<option value="">분류 없음</option>' + base.categories.filter((c) => c.kind === fa.kind.value).map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join(""); };
  fa.kind.onchange = drawFixedCats; drawFixedCats();
  fa.amount.addEventListener("input", () => { const n = parseAmount(fa.amount.value.replace(/[^\d]/g, "")); fa.amount.value = n ? n.toLocaleString("ko-KR") : ""; });
  fa.onsubmit = async (e) => {
    e.preventDefault();
    const amount = parseAmount(fa.amount.value);
    if (!amount || amount <= 0) { toast("금액을 넣어 주십시오.", "error"); return; }
    if (fa.end.value && fa.end.value < fa.start.value) { toast("끝 월이 시작 월보다 빠릅니다.", "error"); return; }
    const { error } = await sb.from("money_recurring").insert({ name: fa.name.value.trim(), kind: fa.kind.value, amount, category_id: fa.category.value || null,
      account_id: fa.account.value, day: Number(fa.day.value), start_month: fa.start.value, end_month: fa.end.value || null });
    if (error) { toast("추가하지 못했습니다. 데이터베이스 설정(money.sql)을 확인해 주십시오.", "error"); return; }
    toast("고정 항목을 추가했습니다"); rerender();
  };
  $$(".fixed-list li[data-r]").forEach((li) => $("button", li).onclick = async () => {
    const r = base.recurring.find((x) => x.id === li.dataset.r);
    if (!confirm(`'${r.name}' 고정 항목을 그만두시겠습니까? 이미 들어간 내역은 그대로 남습니다.`)) return;
    await sb.from("money_recurring").delete().eq("id", r.id);
    toast("그만뒀습니다"); rerender();
  });
  $("#budget-form").onsubmit = async (e) => {
    e.preventDefault();
    for (const i of [...$$("[data-b]"), ...$$("[data-g]")]) {
      const id = (i.dataset.b ?? i.dataset.g) || null, n = parseAmount(i.value) ?? 0;
      const old = rowOf(id);
      if (old && !n) await sb.from("money_budgets").delete().eq("id", old.id);
      else if (old && n !== Number(old.amount)) await sb.from("money_budgets").update({ amount: n }).eq("id", old.id);
      else if (!old && n) await sb.from("money_budgets").insert({ category_id: id, amount: n, month: bm || null });
    }
    toast(bm ? `${bm.replace("-", ".")} 예산을 저장했어요` : "예산·목표를 저장했습니다");
    go(bm ? `#/?m=${bm}` : "#/", true);
  };
  $$(".cats-manage li[data-id]").forEach((li) => {
    const id = li.dataset.id, c = catOf(id);
    const [color, name] = $$("input", li);
    const save = $("[data-save]", li);
    // 고친 것이 있을 때만 '저장'이 나오고, 눌러야 바뀜
    const color0 = color.value;
    const changed = () => { save.hidden = name.value.trim() === c.name && color.value === color0; };
    color.oninput = changed; name.oninput = changed;
    name.onkeydown = (e) => { if (e.key === "Enter" && !e.isComposing && !save.hidden) save.click(); };
    save.onclick = async () => {
      const v = name.value.trim();
      if (!v) { toast("분류 이름을 넣어 주십시오.", "error"); name.focus(); return; }
      if (base.categories.some((x) => x.id !== id && x.kind === c.kind && x.name === v)) { toast(`'${v}' 분류가 이미 있습니다.`, "error"); name.focus(); return; }
      save.disabled = true;
      const { error } = await sb.from("money_categories").update({ name: v, color: color.value }).eq("id", id);
      save.disabled = false;
      if (error) { toast("저장하지 못했습니다.", "error"); return; }
      toast("분류를 저장했습니다"); rerender();
    };
    $("[data-del]", li).onclick = async () => {
      if (!confirm(`'${c.name}' 분류를 지우시겠습니까? 이 분류였던 내역은 '분류 없음'이 됩니다.`)) return;
      await sb.from("money_categories").delete().eq("id", id);
      rerender();
    };
  });
  $$(".cat-group").forEach((g) => {
    const btn = $("[data-cat-new]", g);
    btn.onclick = () => { btn.hidden = true; openCatAdd($(".cat-add", g), g.dataset.kind, { onAdded: () => rerender(), onClose: () => { btn.hidden = false; } }); };
  });
}

/* ---------- 가져오기 ---------- */
// 엑셀 파일은 이 화면에서만 필요하므로 그때 불러옴 (SheetJS)
async function loadXlsx() {
  if (window.XLSX) return window.XLSX;
  await new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = window.__XLSX_URL__ ?? "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
    s.onload = res; s.onerror = () => rej(new Error("엑셀 읽기 도구를 불러오지 못했습니다."));
    document.head.append(s);
  });
  return window.XLSX;
}

/** 파일 비밀번호 묻기. 취소하면 멈춤 */
function askPassword(what, first) {
  const pw = prompt(first ? `${what} 비밀번호를 입력해 주십시오. (은행 거래내역 파일은 보통 생년월일 6자리입니다)` : "비밀번호가 맞지 않습니다. 다시 입력해 주십시오.");
  if (pw === null) throw new Error("비밀번호를 넣어야 파일을 열 수 있습니다.");
  return pw;
}

/** 엑셀·CSV 읽기. 비밀번호가 걸려 있으면 물어보고 풂 (xlsx는 직접 풀고, 옛 xls는 SheetJS에 비밀번호를 넘김) */
async function readWorkbook(XLSX, file) {
  const data = new Uint8Array(await file.arrayBuffer());
  const { isEncryptedOffice, decryptOffice, WrongPassword } = await import("./office-crypto.js?v=202701011241");
  if (isEncryptedOffice(XLSX.CFB, data)) {
    for (let first = true; ; first = false) {
      const pw = askPassword("엑셀 파일", first);
      try { return XLSX.read(await decryptOffice(XLSX.CFB, data, pw), { type: "array" }); } catch (err) { if (!(err instanceof WrongPassword)) throw err; }
    }
  }
  try { return XLSX.read(data, { type: "array" }); } catch (err) {
    if (!/password|encrypt/i.test(err?.message ?? "")) throw err;
  }
  for (let first = true; ; first = false) {
    const password = askPassword("엑셀 파일", first);
    try { return XLSX.read(data, { type: "array", password }); } catch (err) { if (!/password|encrypt/i.test(err?.message ?? "")) throw err; }
  }
}

// PDF는 pdf.js로 글자 조각과 위치를 꺼냄 (이것도 이 화면에서만 불러옴)
const PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38";
async function loadPdfjs() {
  const base = window.__PDFJS_URL__ ?? PDFJS;
  const pdfjs = await import(`${base}/legacy/build/pdf.min.mjs`);
  pdfjs.GlobalWorkerOptions.workerSrc = `${base}/legacy/build/pdf.worker.min.mjs`;
  return { pdfjs, base };
}

/** PDF → 줄 목록 [{page, y, h, cells: [{x0, x1, text}]}] (위→아래). 비밀번호가 걸려 있으면 물어봄 */
async function pdfLines(file) {
  const { pdfjs, base } = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  let doc, password;
  for (;;) {
    try {
      doc = await pdfjs.getDocument({ data: data.slice(), password, cMapUrl: `${base}/cmaps/`, cMapPacked: true, standardFontDataUrl: `${base}/standard_fonts/` }).promise;
      break;
    } catch (err) {
      if (err?.name !== "PasswordException") throw new Error("PDF를 열지 못했습니다.");
      password = askPassword("PDF", password === undefined);
    }
  }
  const lines = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { items } = await page.getTextContent();
    const parts = items.filter((it) => it.str && it.str.trim()).map((it) => {
      const h = Math.abs(it.height || Math.hypot(it.transform[2], it.transform[3])) || 10;
      return { x0: it.transform[4], x1: it.transform[4] + it.width, y: it.transform[5], h, text: it.str };
    }).sort((a, b) => b.y - a.y || a.x0 - b.x0);
    // 높이가 거의 같은 조각끼리 한 줄, 한 줄 안에서 가까이 붙은 조각끼리 한 칸
    const rowsOnPage = [];
    for (const p of parts) {
      const row = rowsOnPage.find((r) => Math.abs(r.y - p.y) < Math.max(r.h, p.h) * 0.5);
      if (row) row.parts.push(p); else rowsOnPage.push({ y: p.y, h: p.h, parts: [p] });
    }
    for (const r of rowsOnPage.sort((a, b) => b.y - a.y)) {
      const cells = [];
      for (const p of r.parts.sort((a, b) => a.x0 - b.x0)) {
        const last = cells.at(-1);
        if (last && p.x0 - last.x1 < r.h * 0.45) { last.text += (p.x0 - last.x1 > r.h * 0.15 ? " " : "") + p.text; last.x1 = Math.max(last.x1, p.x1); }
        else cells.push({ x0: p.x0, x1: p.x1, text: p.text });
      }
      lines.push({ page: n, y: r.y, h: r.h, cells });
    }
  }
  return lines;
}

async function renderImport() {
  document.title = "가져오기 — $TDL";
  app.innerHTML = shell("/import", loading());
  bindShell();
  const def = base.accounts.find((a) => a.bank === "kakao") ?? base.accounts[0];
  fill(`<section class="paper import-card">
      <h3>은행 거래내역 파일 올리기</h3>
      <p class="muted small">엑셀(xlsx)·CSV·PDF. 계좌번호는 저장하지 않습니다.</p>
      <div class="grid2">
        <label class="field">어느 계좌의 파일입니까?<select class="input" id="i-acc">${base.accounts.filter((a) => a.bank !== "cash").map((a) => `<option value="${a.id}" ${a.id === def?.id ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>
        <label class="field">파일<input class="input" type="file" id="i-file" accept=".xlsx,.xls,.csv,.pdf,application/pdf"></label>
      </div>
    </section>
    <section class="paper import-card">
      <h3>거래내역 캡처 글자 붙여넣기</h3>
      <p class="muted small">하나원큐·NH 화면을 읽습니다. 위에서 고른 계좌로 들어갑니다.</p>
      <textarea class="input" id="i-paste" rows="6" placeholder="2026.10.16 15:11&#10;김도현&#10;-34,000원&#10;0원"></textarea>
      <div class="actions"><button class="btn primary" type="button" id="i-read">읽기</button></div>
      <details class="shot-ai"><summary class="muted small">캡처 이미지로 바로 읽기 (Anthropic API 키를 넣었을 때만)</summary>
        <label class="field">캡처 (여러 장 가능)<input class="input" type="file" id="i-shot" accept="image/*" multiple></label>
        <p class="muted small">캡처를 Claude로 보내 읽고, 저장하지 않습니다.</p>
      </details>
    </section>
    <div id="preview"></div>`);
  $("#i-read").onclick = () => {
    const rows = parsePastedHistory($("#i-paste").value);
    if (!rows.length) { $("#preview").innerHTML = `<div class="paper notice"><h2>읽지 못했습니다</h2><p>거래를 찾지 못했습니다. 거래내역 목록 화면의 글자를 전체 복사했는지 확인해 주십시오.</p></div>`; return; }
    reviewShots($("#preview"), $("#i-acc").value, rows);
  };
  $("#i-shot").onchange = async (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (!files.length) return;
    const box = $("#preview");
    box.innerHTML = `<div class="paper notice"><h2>캡처를 읽는 중…</h2><p>장 수에 따라 10초~1분쯤 걸립니다.</p></div>`;
    try {
      const images = await shotPieces(files);
      const { data, error } = await sb.functions.invoke("money-ocr", { body: { images } });
      if (error || data?.error) {
        let msg = data?.error;
        try { msg = msg ?? (await error.context.json()).error; } catch { /* 메시지 없음 */ }
        throw new Error(msg || "캡처를 읽지 못했습니다. 잠시 뒤 다시 해 주십시오.");
      }
      const items = fromScreenshotRows(data.items);
      if (!items.length) throw new Error("캡처에서 거래를 찾지 못했습니다. 거래내역 목록 화면인지 확인해 주십시오.");
      reviewShots(box, $("#i-acc").value, items.map((t) => ({ ...t, date: kstDay(t.occurred_at), time: kstTime(t.occurred_at) })));
    } catch (err) {
      box.innerHTML = `<div class="paper notice"><h2>읽지 못했습니다</h2><p>${esc(err.message)}</p></div>`;
    }
  };
  $("#i-file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const box = $("#preview");
    box.innerHTML = loading();
    try {
      if (/\.pdf$/i.test(file.name) || file.type === "application/pdf") {
        const lines = await pdfLines(file);
        const rows = alignPdfRows(lines);
        if (rows) {
          const { error, items } = parseBankRows(rows);
          if (!error) { await previewImport(box, $("#i-acc").value, items); return; }
        }
        // 표 모양이 아닌 PDF(앱 화면을 PDF로 저장한 것 등)는 붙여넣기처럼 읽고 확인 표로
        const pasted = parsePastedHistory(lines.map((l) => l.cells.map((c) => c.text).join(" ")).join("\n"));
        if (!pasted.length) throw new Error("PDF에서 거래내역 표를 찾지 못했습니다. 은행에서 받은 거래내역 PDF인지 확인해 주십시오.");
        reviewShots(box, $("#i-acc").value, pasted);
        return;
      }
      const XLSX = await loadXlsx();
      const wb = await readWorkbook(XLSX, file);
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: "" });
      const { error, items } = parseBankRows(rows);
      if (error) { box.innerHTML = `<div class="paper notice"><h2>읽지 못했습니다</h2><p>${esc(error)}</p></div>`; return; }
      await previewImport(box, $("#i-acc").value, items);
    } catch (err) {
      box.innerHTML = `<div class="paper notice"><h2>읽지 못했습니다</h2><p>${esc(err.message)}</p></div>`;
    }
  };
}

// 캡처 → 보낼 이미지 조각: 가로 1000px까지 줄이고, 긴 캡처는 위아래로 조금 겹치게 잘라 글자가 작아지지 않게 함
const SHOT_W = 1000, SHOT_H = 1600, SHOT_OVERLAP = 160, SHOT_MAX = 8;
async function shotPieces(files) {
  const out = [];
  for (const f of files) {
    const img = await createImageBitmap(f).catch(() => null);
    if (!img) throw new Error(`${f.name}: 이미지를 열지 못했습니다.`);
    const scale = Math.min(1, SHOT_W / img.width);
    const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
    for (let y = 0; y < h; y += SHOT_H - SHOT_OVERLAP) {
      const ph = Math.min(SHOT_H, h - y);
      if (y > 0 && ph <= SHOT_OVERLAP) break; // 앞 조각과 겹치는 자투리
      const c = document.createElement("canvas");
      c.width = w; c.height = ph;
      c.getContext("2d").drawImage(img, 0, -y, w, h);
      out.push({ media_type: "image/jpeg", data: c.toDataURL("image/jpeg", 0.9).split(",")[1] });
      if (out.length > SHOT_MAX) throw new Error(`캡처가 너무 길거나 많습니다. 한 번에 ${SHOT_MAX}조각까지 읽을 수 있으니 나눠서 올려 주십시오.`);
      if (y + ph >= h) break;
    }
  }
  return out;
}

// 캡처에서 읽은 내역을 저장 전에 확인·수정 (잘못 읽은 줄은 고치거나 빼기)
// rows: [{date "YYYY-MM-DD"|"", time, amount, place, balance_after, tx_type, memo}]
function reviewShots(box, accountId, rows) {
  const noDate = rows.filter((r) => !r.date).length;
  box.innerHTML = `<section class="paper import-card">
    <h3>읽은 내역 확인 <span class="muted small">${rows.length}건</span></h3>
    <p class="muted small">나가는 돈은 −, 들어오는 돈은 +입니다.</p>
    ${noDate ? `<p class="s-msg small">날짜 줄이 캡처 위로 잘려서 날짜를 모르는 줄이 ${noDate}건 있습니다. 날짜를 채워 주십시오.</p>` : ""}
    <div class="table-scroll"><table class="import-table shot-table"><thead><tr><th></th><th>날짜</th><th>시각</th><th>누구·어디</th><th class="r">금액</th></tr></thead><tbody>
      ${rows.map((t, i) => `<tr data-i="${i}"><td><input type="checkbox" class="s-on" checked aria-label="이 줄 넣기"></td>
        <td><input class="input s-date${t.date ? "" : " need"}" type="date" value="${t.date}"></td>
        <td><input class="input s-time" type="time" step="1" value="${esc(t.time)}"></td>
        <td><input class="input s-place" value="${esc(t.place)}" maxlength="100">${t.tx_type || t.memo ? `<small class="muted">${esc([t.tx_type, t.memo].filter(Boolean).join(" · "))}</small>` : ""}</td>
        <td class="r"><input class="input s-amount" inputmode="numeric" value="${t.amount > 0 ? "+" : "−"}${Math.abs(t.amount).toLocaleString("ko-KR")}"></td></tr>`).join("")}
    </tbody></table></div>
    <p class="s-msg small" id="s-msg" role="status"></p>
    <div class="actions"><button class="btn primary" type="button" id="s-next">다음: 중복 확인</button></div>
  </section>`;
  box.querySelectorAll(".s-date.need").forEach((el) => el.addEventListener("input", () => el.classList.toggle("need", !el.value)));
  $("#s-next").onclick = async () => {
    const out = [];
    for (const tr of box.querySelectorAll("tbody tr")) {
      if (!tr.querySelector(".s-on").checked) continue;
      const t = rows[tr.dataset.i];
      const at = parseKstDateTime(`${tr.querySelector(".s-date").value} ${tr.querySelector(".s-time").value || "00:00"}`);
      const amount = parseAmount(tr.querySelector(".s-amount").value.replace(/[−–]/g, "-"));
      if (!at || !amount) { $("#s-msg").textContent = "날짜와 금액을 확인해 주십시오."; tr.querySelector(at ? ".s-amount" : ".s-date").focus(); return; }
      // 금액을 고쳤으면 잔액은 맞지 않을 수 있어 뺌
      out.push({ occurred_at: at, amount, place: tr.querySelector(".s-place").value.trim(), balance_after: amount === t.amount ? t.balance_after ?? null : null, tx_type: t.tx_type ?? "", memo: t.memo ?? "" });
    }
    if (!out.length) { $("#s-msg").textContent = "넣을 줄이 없습니다."; return; }
    box.innerHTML = loading();
    await previewImport(box, accountId, out);
  };
}

async function previewImport(box, accountId, items) {
  const times = items.map((t) => Date.parse(t.occurred_at));
  const from = new Date(Math.min(...times) - 2 * 86400000).toISOString(), to = new Date(Math.max(...times) + 2 * 86400000).toISOString();
  const data = await selectAll(() => sb.from("money_transactions").select("*").gte("occurred_at", from).lt("occurred_at", to));
  const existing = data ?? [];
  const keys = new Set(existing.map((t) => t.import_key).filter(Boolean));
  const byKey = new Map(existing.filter((t) => t.import_key).map((t) => [t.import_key, t]));
  const fixes = []; // 이미 있는 내역인데 이번 파일에서 거래 상대·거래구분을 다르게(더 바르게) 읽은 것
  // 손으로 넣은 내역(예정으로 적어 둔 적금 넣기 같은 짝도 포함)과 파일 내역이 같으면 하나로 합치고 확정
  const manuals = existing.filter((t) => t.source === "manual" && (!t.pair_id || t.planned));
  // PAY 급여 예정은 날짜가 며칠 어긋날 수 있어 파일 기간 밖의 것도 봄
  const payRows = await selectAll(() => sb.from("money_transactions").select("*").not("pay_month", "is", null));
  manuals.push(...payRows.filter((t) => t.source === "manual" && !manuals.some((x) => x.id === t.id)));
  const taken = new Set();
  const fresh = [], merges = [];
  let dup = 0;
  for (const it of items) {
    const key = importKey(accountId, it);
    if (keys.has(key)) {
      dup++;
      const old = byKey.get(key);
      if (old && it.place && (old.place !== it.place || old.tx_type !== it.tx_type)) fixes.push({ id: old.id, place: it.place, tx_type: it.tx_type });
      continue;
    }
    keys.add(key);
    const t = { ...it, account_id: accountId, import_key: key, source: "import" };
    const m = findManualMatch(t, manuals, taken);
    if (m) { taken.add(m.id); merges.push({ manual: m, t }); continue; }
    fresh.push({ ...t, ...classify(t, base.rules, base.categories), _new: true, id: `new-${fresh.length}` });
  }
  // 취소 짝: 이 계좌의 새 내역과 기존 내역 사이에서
  const pool = [...fresh, ...existing.filter((t) => t.account_id === accountId && t.kind !== "cancel")];
  const cancels = findCancelPairs(pool);
  for (const pair of cancels) for (const t of pair) t.kind = "cancel";
  // 이체 짝: 새 내역과 다른 내 계좌의 내역 사이에서
  const transferPool = [...fresh.filter((t) => t.kind !== "cancel"), ...existing.filter((t) => t.account_id !== accountId && !t.pair_id && t.kind !== "cancel")];
  const transferCat = base.categories.find((c) => c.kind === "transfer")?.id ?? null;
  const transfers = findTransferPairs(transferPool).filter((p) => p.some((t) => t._new));
  for (const pair of transfers) { const pid = crypto.randomUUID(); for (const t of pair) { t.kind = "transfer"; t.category_id = transferCat; t.pair_id = pid; } }

  const show = fresh.slice().sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const tag = (t) => { const k = effectiveKind(t); return k === "expense" || k === "income" ? "" : `<span class="tag ${k}">${kindName(k)}</span>`; };
  box.innerHTML = `<section class="paper import-card">
    <h3>미리보기</h3>
    <ul class="import-stats">
      <li><b>${fresh.length}</b>새 내역</li>
      <li><b>${merges.length}</b>직접 넣은 것과 합침</li>
      <li><b>${dup}</b>이미 있음 (건너뜀)</li>
      ${fixes.length ? `<li><b>${fixes.length}</b>이미 있는 내역의 거래 상대 고침</li>` : ""}
      <li><b>${cancels.length}</b>결제 취소 짝</li>
      <li><b>${transfers.length}</b>내 계좌 이체</li>
    </ul>
    ${show.length ? `<div class="table-scroll"><table class="import-table"><thead><tr><th>날짜</th><th>어디서</th><th>거래구분</th><th>분류</th><th class="r">금액</th></tr></thead><tbody>
      ${show.slice(0, 80).map((t) => `<tr><td>${kstDay(t.occurred_at).slice(5).replace("-", ".")} ${kstTime(t.occurred_at)}</td><td>${esc(t.place)}</td><td class="muted">${esc(t.tx_type)}</td>
        <td>${tag(t)}${effectiveKind(t) === "expense" || effectiveKind(t) === "income" ? esc(catOf(t.category_id)?.name ?? "분류 없음") : ""}</td><td class="r ${effectiveKind(t)}">${signedWon(t.amount)}</td></tr>`).join("")}
    </tbody></table></div>${show.length > 80 ? `<p class="muted small">외 ${show.length - 80}건</p>` : ""}` : ""}
    ${fixes.length ? `<p class="muted small">이미 있는 내역 ${fixes.length}건은 거래 상대를 이번에 읽은 대로 고칩니다. (예: ${esc(fixes.slice(0, 3).map((f) => f.place).join(", "))})</p>` : ""}
    <div class="actions"><button class="btn primary" type="button" id="i-save" ${fresh.length + merges.length + fixes.length ? "" : "disabled"}>${[fresh.length + merges.length ? `${fresh.length + merges.length}건 저장` : "", fixes.length ? `${fixes.length}건 고치기` : ""].filter(Boolean).join(" · ") || "새로 저장할 내역이 없습니다"}</button></div>
  </section>`;
  $("#i-save").onclick = async () => {
    $("#i-save").disabled = true; $("#i-save").textContent = "저장 중…";
    const rows = fresh.map(({ _new, id, ...t }) => t);
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await sb.from("money_transactions").insert(rows.slice(i, i + 200));
      if (error) { toast("저장하지 못했습니다. 다시 시도해 주십시오.", "error"); $("#i-save").disabled = false; $("#i-save").textContent = "다시 저장"; return; }
    }
    for (const { manual, t } of merges) {
      await sb.from("money_transactions").update({ occurred_at: t.occurred_at, amount: t.amount, balance_after: t.balance_after, tx_type: t.tx_type, import_key: t.import_key, source: "import", place: manual.place || t.place, planned: false }).eq("id", manual.id);
      // 예정으로 적어 둔 짝(적금 넣기·이체)의 반대쪽도 확정
      if (manual.planned && manual.pair_id) await sb.from("money_transactions").update({ planned: false }).eq("pair_id", manual.pair_id);
    }
    // 기존 내역 중 짝이 된 것도 표시를 바꿈
    for (const t of [...cancels.flat(), ...transfers.flat()].filter((x) => !x._new)) {
      await sb.from("money_transactions").update({ kind: t.kind, category_id: t.category_id ?? null, pair_id: t.pair_id ?? null }).eq("id", t.id);
    }
    for (const f of fixes) await sb.from("money_transactions").update({ place: f.place, tx_type: f.tx_type }).eq("id", f.id);
    toast(rows.length + merges.length ? `${rows.length + merges.length}건을 저장했어요${fixes.length ? ` · ${fixes.length}건 고쳤어요` : ""}` : `${fixes.length}건을 고쳤어요`);
    const latest = items.map((t) => t.occurred_at).sort().at(-1);
    go(`#/list?m=${kstMonth(latest)}`);
  };
}

/* ---------- 라우터 ---------- */
async function route() {
  document.querySelectorAll("dialog").forEach((d) => d.remove());
  const { path, params } = parseHash();
  if (path === "/login") return state.user ? go("#/", true) : renderLogin();
  if (!state.user) return go("#/login", true);
  if (!state.profile) {
    const { data } = await sb.from("profiles").select("nickname, approved").eq("id", state.user.id).maybeSingle();
    state.profile = data ?? { nickname: "", approved: false };
  }
  if (!state.profile.approved) {
    app.innerHTML = shell("/", '<div class="paper notice"><h2>승인을 기다리고 있습니다</h2><p>관리자가 가입을 승인하면 가계부를 쓸 수 있습니다.</p></div>');
    bindShell(); $("#fab")?.remove(); return;
  }
  try {
    await loadBase();
    if (path === "/list") return await renderList(params);
    if (path === "/accounts") return await renderAccounts(params);
    if (path === "/budget") return await renderBudget(params);
    if (path === "/import") return await renderImport();
    if (path === "/saving") return await renderSaving(params);
    if (path === "/debts") return await renderDebts();
    return await renderMonth(params);
  } catch (err) {
    console.error(err); // 원인 확인용 (화면에는 안내만)
    app.innerHTML = shell("/", '<div class="paper notice"><h2>불러오지 못했습니다</h2><p>잠시 뒤 새로고침해 주십시오. 계속되면 데이터베이스 설정(money.sql)을 확인해 주십시오.</p></div>');
    bindShell();
  }
}

async function start() {
  if ((!SUPABASE_URL || !SUPABASE_ANON_KEY) && !window.__MONEY_TEST_CLIENT__) {
    app.innerHTML = '<main class="auth"><div class="paper notice"><h2>연결 준비 중</h2><p>js/config.js에 Supabase 주소와 키를 넣어 주십시오.</p></div></main>';
    return;
  }
  sb = await meiroClient(window.__MONEY_TEST_CLIENT__); // 아래 FEEDBACK 칸도 같은 로그인을 씀
  const { data } = await sb.auth.getSession();
  state.user = data.session?.user ?? null;
  sb.auth.onAuthStateChange((event, session) => {
    const before = state.user?.id;
    state.user = session?.user ?? null;
    if (state.user?.id === before) return;
    state.profile = null;
    if (event === "SIGNED_IN" && parseHash().path === "/login") go("#/", true);
    else if (!state.user) go("#/login", true);
  });
  window.addEventListener("hashchange", route);
  route();
}

start();
