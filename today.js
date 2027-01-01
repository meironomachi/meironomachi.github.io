// meiro.kr 첫 화면 'TODAY' 요약: 돈($TDL) · 근무(MEIROPAY) · 일기·글(일기장·MEIRONOTE) · 할 일과 습관(일기장) · 독서(MEIROBOOK)
// 각 사이트와 같은 Supabase 로그인을 씀. 일기 본문은 가져오지 않음.
import { effectiveKind, won } from "/money/js/money.js?v=202701011710";
import { materializeRecurring, syncCarry, syncPay } from "/money/js/sync.js?v=202701011710";
import { activeIntervals } from "/library/js/library.js";

import { esc, client as newClient } from "./meiro.js?v=1";

const box = document.getElementById("today");
const pad = (n) => String(n).padStart(2, "0");
const kst = (d = new Date()) => { const k = new Date(d.getTime() + 9 * 3600000); return `${k.getUTCFullYear()}-${pad(k.getUTCMonth() + 1)}-${pad(k.getUTCDate())}`; };
/* TODAY 의 하루는 새벽 4시에 바뀜: 4시 전까지는 아직 어제 */
const TURN = 4 * 3600000;
const dayOf = (ms) => kst(new Date(ms - TURN));
const dayStart = (day) => Date.parse(`${day}T00:00:00+09:00`) + TURN;
const addDays = (ymd, n) => { const t = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10) + n)); return t.toISOString().slice(0, 10); };

async function client() {
  if (window.__TODAY_TEST_CLIENT__) return window.__TODAY_TEST_CLIENT__;
  return newClient(); // 아래 FEEDBACK 칸도 같은 연결을 씀
}

/** 한 줄 요약. 줄 전체가 링크 */
const line = (emoji, title, href, value) => `<a class="tline" href="${href}"><span>${emoji} ${title}</span><b>${value}</b></a>`;
const failed = (emoji, title, href) => line(emoji, title, href, "<small>불러오지 못했습니다</small>");
/** 오류면 던져서 그 줄만 '불러오지 못했습니다'로 */
const rows = ({ data, error }) => { if (error) throw error; return data ?? []; };
const minutes = (min) => `${min >= 60 ? `${Math.floor(min / 60)}시간${min % 60 ? " " : ""}` : ""}${min % 60 || min < 60 ? `${min % 60}분` : ""}`;
/** 오늘 · 내일 · 3일 뒤 */
const dayName = (day, today) => { const n = Math.round((Date.parse(day) - Date.parse(today)) / 86400000); return n === 0 ? "오늘" : n === 1 ? "내일" : `${n}일 뒤`; };

/* ---------- 돈: 오늘 쓴 돈 ---------- */
async function moneyLine(sb, today) {
  const from = Date.parse(`${today}T00:00:00+09:00`);
  const txs = rows(await sb.from("money_transactions").select("occurred_at, amount, kind, planned, place, tx_type, memo, category_id, account_id").gte("occurred_at", new Date(from).toISOString()).lt("occurred_at", new Date(from + 86400000 + TURN).toISOString()))
    .filter((t) => { const ms = Date.parse(t.occurred_at); return ms === from || (ms !== from + 86400000 && dayOf(ms) === today); }); // 0시 정각은 시각 없이 날짜만 적힌 내역이라 그 날짜로 셈
  return line("💵", "오늘 쓴 돈", "/money/", won(txs.filter((t) => !t.planned && effectiveKind(t) === "expense").reduce((a, t) => a - t.amount, 0)));
}

/** $TDL 을 열지 않은 달이어도 고정 항목, 이월금과 급여 예정이 들어 있게 맞춤 */
async function syncMoney(sb, month) {
  const [a, c, r, have] = await Promise.all([
    sb.from("money_accounts").select("*").order("sort"),
    sb.from("money_categories").select("*"),
    sb.from("money_recurring").select("*"),
    sb.from("money_transactions").select("id").eq("carry_month", month).limit(1),
  ]);
  const base = { accounts: a.data ?? [], categories: c.data ?? [], recurring: r.data ?? [] };
  if (!base.accounts.length) return false;
  const fixed = await materializeRecurring(sb, base); // 이월금은 고정 항목까지 적힌 뒤의 잔액
  const done = await Promise.all([have.data?.length && !fixed ? false : syncCarry(sb, base, month), syncPay(sb, base, month).catch(() => false)]);
  return fixed || done.some(Boolean);
}

/* ---------- 근무: 다음 근무 (오늘 것이 아직 안 끝났으면 오늘 것) ---------- */
async function payLine(sb, today) {
  const [shifts, places] = await Promise.all([
    sb.from("pay_shifts").select("place_id, work_date, start_time, end_time").gte("work_date", today).lt("work_date", addDays(today, 60)).then(rows),
    sb.from("pay_places").select("id, name, pay_kind").then(rows),
  ]);
  const next = shifts.map((s) => {
    const place = places.find((p) => p.id === s.place_id), [from, to] = [s.start_time.slice(0, 5), s.end_time.slice(0, 5)];
    const allDay = place?.pay_kind === "daily" || from === to;
    return { day: s.work_date, from, name: place?.name ?? "근무", time: allDay ? "" : `${from}~${to}`, end: Date.parse(`${s.work_date}T${to}:00+09:00`) + (allDay || to < from ? 86400000 : 0) };
  }).filter((s) => s.end > Date.now()).sort((a, b) => a.day.localeCompare(b.day) || a.from.localeCompare(b.from))[0];
  return line("💰", "다음 근무", "/pay/", next ? `${dayName(next.day, today)}${next.time ? ` ${next.time}` : ""} <small>${esc(next.name)}</small>` : "<small>없음</small>");
}

/* ---------- 일기, 할 일·습관 ---------- */
async function diaryParts(sb, today) {
  const month = today.slice(0, 7);
  const [entry, sheet] = await Promise.all([
    sb.from("entries").select("page").eq("entry_date", today).limit(1).then((r) => rows(r)[0]),
    sb.from("diary_habits").select("habits").eq("month", month).limit(1).then((r) => rows(r)[0]?.habits ?? []),
  ]);
  const now = entry?.page ?? {};
  const diary = line("📝", "오늘 일기", `/saytqtul/#/calendar?date=${today}`, entry ? "썼습니다 ✓" : "쓰러 가기 →");

  const todos = (now.todos ?? []).filter((t) => t?.text?.trim());
  const day = Number(today.slice(8));
  const habits = (Array.isArray(sheet) ? sheet : []).filter((h) => h?.name?.trim()).map((h) => ({ name: h.name, n: h.days?.length ?? 0, on: !!h.days?.includes(day) }));
  const check = (on, text, extra = "") => `<li class="${on ? "done" : ""}"><span class="ck" role="img" aria-label="${on ? "했음" : "아직"}">${on ? "✓" : ""}</span><span class="txt">${esc(text)}</span>${extra}</li>`;
  const group = (title, href, list) => (list.length ? `<div class="tgroup"><a href="${href}">${title} <b>${list.filter((x) => x.on).length}/${list.length}</b></a><ul class="todos">${list.map((x) => check(x.on, x.name, x.n === undefined ? "" : `<small>${x.n}일</small>`)).join("")}</ul></div>` : "");
  return [diary, group("✅ 할 일", `/saytqtul/#/calendar?date=${today}`, todos.map((t) => ({ name: t.text, on: t.done }))) + group("🌱 습관", `/saytqtul/#/habits?month=${month}`, habits)];
}

/* ---------- 독서: 오늘 읽은 시간 ---------- */
async function bookLine(sb, today) {
  const from = dayStart(today), to = from + 86400000;
  const sessions = rows(await sb.from("reading_sessions").select("started_at, ended_at, pauses").gte("started_at", new Date(from - 86400000).toISOString()));
  const ms = sessions.flatMap((s) => activeIntervals(s)).reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0);
  return line("📖", "오늘 읽은 시간", "/library/", minutes(Math.round(ms / 60000)));
}

/* ---------- 그리기 ---------- */
async function draw() {
  if (!box) return;
  const today = dayOf(Date.now());
  let sb = null, session = null;
  try { sb = await client(); session = (await sb.auth.getSession()).data.session; } catch { /* 연결 실패 → 로그인 안내 */ }
  const grid = box.querySelector(".tgrid");
  if (!session) grid.innerHTML = '<p class="tmuted">로그인하면 오늘의 요약을 보여 줍니다</p>';
  else {
    grid.innerHTML = '<p class="tmuted">불러오는 중…</p>';
    const [money, pay, [diary, checks], book] = await Promise.all([
      moneyLine(sb, today).catch(() => failed("💵", "오늘 쓴 돈", "/money/")),
      payLine(sb, today).catch(() => failed("💰", "다음 근무", "/pay/")),
      diaryParts(sb, today).catch(() => [failed("📝", "오늘 일기", "/saytqtul/"), ""]),
      bookLine(sb, today).catch(() => failed("📖", "오늘 읽은 시간", "/library/")),
    ]);
    grid.innerHTML = `<div class="tlines">${money}${pay}${diary}${book}</div>${checks}`;
    syncMoney(sb, kst().slice(0, 7)).catch(() => {}); // $TDL·하루얼마가 새 달에도 맞게
  }
}

try { localStorage.removeItem("meiro-todomate"); } catch { /* 예전 투두메이트 연결은 쓰지 않으므로 지움 */ }
draw();
// 새벽 4시가 지나면 날짜가 바뀌므로 다시 그림
let day = dayOf(Date.now());
setInterval(() => { const now = dayOf(Date.now()); if (now !== day) { day = now; draw(); } }, 60000);
