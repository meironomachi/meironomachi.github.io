// meiro.kr 첫 화면 'TODAY' 요약: 돈($TDL) · 근무(MEIROPAY) · 일기·글(일기장·MEIRONOTE) · 할 일과 습관(일기장) · 독서(MEIROBOOK)
// 각 사이트와 같은 Supabase 로그인을 씀. 일기 본문은 가져오지 않음.
import { budgetAmount, effectiveKind, inflowByCat, monthSummary as moneyMonth, withCarry, won, CARRY_CAT } from "/money/js/money.js?v=202701011525";
import { materializeRecurring, syncCarry, syncPay } from "/money/js/sync.js?v=202701011525";
import { monthSummary as payMonth } from "/pay/js/pay.js";
import { dayKey, minutesByDay, streak } from "/library/js/library.js";

import { esc, client as newClient } from "./meiro.js?v=1";

const box = document.getElementById("today");
const pad = (n) => String(n).padStart(2, "0");
const kst = (d = new Date()) => { const k = new Date(d.getTime() + 9 * 3600000); return `${k.getUTCFullYear()}-${pad(k.getUTCMonth() + 1)}-${pad(k.getUTCDate())}`; };
const kstDayOf = (iso) => kst(new Date(iso));
const addDays = (ymd, n) => { const t = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10) + n)); return t.toISOString().slice(0, 10); };
const dot = (s) => s.replaceAll("-", ".");

async function client() {
  if (window.__TODAY_TEST_CLIENT__) return window.__TODAY_TEST_CLIENT__;
  return newClient(); // 아래 FEEDBACK 칸도 같은 연결을 씀
}

// 1,000줄씩 끝까지 읽음
async function all(build) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().order("id").range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}

const card = (emoji, title, href, body) => `<article class="tcard"><h3><a href="${href}">${emoji} ${title}<span aria-hidden="true">→</span></a></h3>${body}</article>`;
const row = (label, value, cls = "") => `<p class="trow ${cls}"><span>${label}</span><b>${value}</b></p>`;
const failed = (emoji, title, href) => card(emoji, title, href, '<p class="tmuted">불러오지 못했습니다</p>');

/** 오늘 · 내일 · 3일 뒤 */
const daysTo = (day, today) => Math.round((Date.parse(day) - Date.parse(today)) / 86400000);
const dayName = (day, today) => { const n = daysTo(day, today); return n === 0 ? "오늘" : n === 1 ? "내일" : `${n}일 뒤`; };
const minutes = (min) => `${min >= 60 ? `${Math.floor(min / 60)}시간${min % 60 ? " " : ""}` : ""}${min % 60 || min < 60 ? `${min % 60}분` : ""}`;

/* ---------- 돈 ---------- */
async function moneyCard(sb, today) {
  const month = today.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const from = new Date(Date.UTC(y, m - 2, 1) - 9 * 3600000).toISOString(), to = new Date(Date.UTC(y, m, 1) - 9 * 3600000 + 7 * 86400000).toISOString();
  const [txs, budgets, accounts, cats] = await Promise.all([
    all(() => sb.from("money_transactions").select("amount, kind, occurred_at, planned, place, tx_type, memo, category_id, account_id").gte("occurred_at", from).lt("occurred_at", to)),
    sb.from("money_budgets").select("amount, category_id, month").then((r) => r.data ?? []),
    sb.from("money_accounts").select("*").then((r) => r.data ?? []),
    sb.from("money_categories").select("id, name").then((r) => r.data ?? []),
  ]);
  // $TDL 첫 화면과 같은 규칙: 수입에 전월 이월금을 넣고, 그 달 예산이 따로 있으면 그것을 씀
  const inMonth = withCarry(txs.filter((t) => kstDayOf(t.occurred_at).startsWith(month)), accounts);
  const s = moneyMonth(inMonth);
  const budget = budgetAmount(budgets, null, month) || null;
  const carry = inflowByCat(inMonth)[CARRY_CAT.id];
  const daysLeft = last - Number(today.slice(8)) + 1;
  const spending = txs.filter((t) => !t.planned && effectiveKind(t) === "expense").map((t) => ({ day: kstDayOf(t.occurred_at), won: -t.amount, cat: t.category_id }));
  const sum = (list) => list.reduce((a, t) => a + t.won, 0);
  const todaySpent = sum(spending.filter((t) => t.day === today));
  // 지난달 같은 날짜까지 쓴 돈과 견줌
  const before = addDays(`${month}-01`, -1).slice(0, 7);
  const then = sum(spending.filter((t) => t.day.startsWith(before) && t.day.slice(8) <= today.slice(8)));
  const gap = sum(spending.filter((t) => t.day.startsWith(month) && t.day <= today)) - then;
  const byCat = {};
  for (const t of spending) if (t.day.startsWith(month)) byCat[t.cat] = (byCat[t.cat] ?? 0) + t.won;
  const [top] = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const topName = top && top[1] > 0 ? cats.find((c) => String(c.id) === top[0])?.name : null;
  const soon = txs.map((t) => ({ ...t, day: kstDayOf(t.occurred_at) })).filter((t) => t.planned && t.day >= today && t.day <= addDays(today, 7)).sort((a, b) => a.day.localeCompare(b.day));
  const left = budget !== null ? budget - s.expense : null;
  return card("💵", "돈", "/money/", `
    ${row("오늘 쓴 돈", won(todaySpent))}
    ${row("이번 달 지출", budget !== null ? `${won(s.expense)} <small>/ ${won(budget)}</small>` : won(s.expense))}
    ${left !== null ? row(left >= 0 ? `남은 ${daysLeft}일 하루에` : "예산 넘음", left >= 0 ? won(Math.floor(left / daysLeft)) : won(-left), left >= 0 ? "" : "neg") : ""}
    ${row("이번 달 수입", `${won(s.income)}${carry ? ` <small>이월 ${won(carry)} 포함</small>` : ""}`)}
    ${then ? row("지난달 이맘때보다", `${won(Math.abs(gap))} ${gap > 0 ? "더 씀" : "덜 씀"}`, gap > 0 ? "neg" : "ok") : ""}
    ${topName ? row("가장 많이 쓴 곳", `${esc(topName)} <small>${won(top[1])}</small>`) : ""}
    ${soon.length ? `<ul class="tlist">${soon.slice(0, 4).map((t) => `<li><span class="tag">${dayName(t.day, today)} 예정</span>${esc(t.place || (t.kind === "income" ? "수입" : "지출"))}<b>${t.amount > 0 ? "+" : "−"}${won(Math.abs(t.amount))}</b></li>`).join("")}</ul>` : ""}`);
}

/** $TDL 을 열지 않은 달이어도 고정 항목, 이월금과 급여 예정이 들어 있게 맞춤. 달라졌으면 true */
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

/* ---------- 근무 ---------- */
async function payCard(sb, today) {
  const month = today.slice(0, 7);
  const start = addDays(`${month}-01`, -7), end = addDays(`${month}-01`, 40);
  const [places, shifts, manual, bonuses] = await Promise.all([
    sb.from("pay_places").select("*").then((r) => r.data ?? []),
    all(() => sb.from("pay_shifts").select("*").gte("work_date", start).lt("work_date", end)),
    sb.from("pay_months").select("*").then((r) => r.data ?? []),
    sb.from("pay_bonuses").select("*").then((r) => r.data ?? []),
  ]);
  const placeOf = (id) => places.find((p) => p.id === id);
  const todays = shifts.filter((s) => s.work_date === today);
  const next = shifts.filter((s) => s.work_date > today).sort((a, b) => a.work_date.localeCompare(b.work_date) || a.start_time.localeCompare(b.start_time))[0];
  const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const week = shifts.filter((s) => s.work_date >= monday && s.work_date < addDays(monday, 7));
  const sum = payMonth(shifts, places, month, manual, bonuses);
  const time = (s) => (placeOf(s.place_id)?.pay_kind === "daily" ? "일당" : `${s.start_time.slice(0, 5)}~${s.end_time.slice(0, 5)}`);
  return card("💰", "근무", "/pay/", `
    ${todays.length ? `<ul class="tlist">${todays.map((s) => `<li><i class="sw" style="background:${esc(placeOf(s.place_id)?.color ?? "var(--g500)")}"></i>${esc(placeOf(s.place_id)?.name ?? "근무")}<b>${time(s)}</b></li>`).join("")}</ul>` : '<p class="tmuted">오늘은 근무가 없습니다</p>'}
    ${next ? row("다음 근무", `${dayName(next.work_date, today)} <small>${dot(next.work_date).slice(5)} ${esc(placeOf(next.place_id)?.name ?? "")} ${time(next)}</small>`) : ""}
    ${row("이번 주 근무", `${week.length}번${week.length ? ` <small>· ${week.filter((s) => s.work_date >= today).length}번 남음</small>` : ""}`)}
    ${row("이번 달 예상 월급", `${won(sum.net)} <small>세후</small>`)}
    ${row("이번 달 일한 시간", `${Math.floor(sum.minutes / 60)}시간${sum.minutes % 60 ? ` ${sum.minutes % 60}분` : ""}`)}`);
}

/* ---------- 일기·글 ---------- */
const MOODS = { best: "最高", good: "좋음", normal: "普通", bad: "별로" }; // 일기장 氣分
const dayLink = (day, text) => `<a href="/saytqtul/#/calendar?date=${day}">${text}</a>`;
/** 한 달 전, 석 달 전, 한 해 전 오늘. 그 달에 없는 날짜(31일 등)는 뺌 */
function sameDays(today) {
  const [y, m, d] = today.split("-").map(Number);
  return [["한 달 전", 1], ["석 달 전", 3], ["반년 전", 6], ["한 해 전", 12]].flatMap(([name, n]) => {
    const t = new Date(Date.UTC(y, m - 1 - n, d));
    return t.getUTCDate() === d ? [[name, t.toISOString().slice(0, 10)]] : [];
  });
}
async function diaryCards(sb, today) {
  const month = today.slice(0, 7);
  const [written, now, posts, sheet] = await Promise.all([
    sb.from("entries").select("entry_date").gte("entry_date", addDays(today, -400)).then((r) => r.data ?? []),
    sb.from("entries").select("page").eq("entry_date", today).limit(1).then((r) => r.data?.[0]?.page ?? {}),
    sb.from("writing_posts").select("id, status, written_on").gte("written_on", `${month}-01`).lt("written_on", addDays(`${month}-01`, 31)).then((r) => (r.data ?? []).filter((p) => p.written_on.startsWith(month))),
    sb.from("diary_habits").select("habits").eq("month", month).limit(1).then((r) => r.data?.[0]?.habits ?? []),
  ]);
  const has = new Set(written.map((e) => e.entry_date)), done = has.has(today);
  let run = 0;
  for (let d = done ? today : addDays(today, -1); has.has(d); d = addDays(d, -1)) run++;
  const count = [...has].filter((d) => d.startsWith(month)).length;
  const sleep = typeof now.sleepStart === "number" && typeof now.sleepEnd === "number" ? (now.sleepEnd - now.sleepStart + 24) % 24 : null;
  const moods = [now.ratings ?? now.rating ?? []].flat().map((id) => MOODS[id]).filter(Boolean);
  const past = sameDays(today).filter(([, d]) => has.has(d));
  const published = posts.filter((p) => p.status !== "draft").length;
  const diary = card("📝", "일기·글", "/saytqtul/", `
    ${row("오늘 일기", done ? dayLink(today, "썼습니다 ✓") : dayLink(today, "쓰러 가기 →"))}
    ${row("이번 달 일기", `${count}편${run > 1 ? ` <small>· ${run}일째 이어 씀</small>` : ""}`)}
    ${moods.length ? row("오늘 기분", moods.join(" · ")) : ""}
    ${sleep !== null ? row("잔 시간", minutes(Math.round(sleep * 60))) : ""}
    ${posts.length ? row("이번 달 올린 글", `<a href="/note/">${published}편</a>${posts.length - published ? ` <small>· 임시 ${posts.length - published}</small>` : ""}`) : ""}
    ${past.map(([name, d]) => row(`${name} 오늘`, dayLink(d, "일기 읽기 →"))).join("")}`);

  const todos = (now.todos ?? []).filter((t) => t?.text?.trim());
  const day = Number(today.slice(8));
  const habits = (Array.isArray(sheet) ? sheet : []).filter((h) => h?.name?.trim()).map((h) => ({ name: h.name, n: h.days?.length ?? 0, on: !!h.days?.includes(day) }));
  const check = (on, text, extra = "") => `<li class="${on ? "done" : ""}"><span class="ck" role="img" aria-label="${on ? "했음" : "아직"}">${on ? "✓" : ""}</span><span class="txt">${esc(text)}</span>${extra}</li>`;
  return [diary, card("✅", "할 일·습관", todos.length && !habits.length ? `/saytqtul/#/calendar?date=${today}` : `/saytqtul/#/habits?month=${month}`, todos.length || habits.length ? `
    ${todos.length ? `${row("오늘 할 일", `${todos.filter((t) => t.done).length}/${todos.length}`)}<ul class="tlist todos">${todos.map((t) => check(t.done, t.text)).join("")}</ul>` : ""}
    ${habits.length ? `${row("오늘 습관", `${habits.filter((h) => h.on).length}/${habits.length}`)}<ul class="tlist todos">${habits.map((h) => check(h.on, h.name, `<b>${h.n}일</b>`)).join("")}</ul>` : ""}`
    : '<p class="tmuted">일기장에 할 일이나 이달의 습관을 적으면 여기에 모입니다</p>')];
}

/* ---------- 독서 ---------- */
async function bookCard(sb, today) {
  const [books, sessions] = await Promise.all([
    sb.from("books").select("title, status, progress, total_pages, progress_unit, finished_on").then((r) => r.data ?? []),
    sb.from("reading_sessions").select("started_at, ended_at, pauses").gte("started_at", new Date(Date.parse(today) - 120 * 86400000).toISOString()).then((r) => r.data ?? []),
  ]);
  const byDay = minutesByDay(sessions), now = dayKey(Date.now()); // 독서의 하루는 새벽 6시부터
  const of = (d) => byDay[d] ?? 0;
  const week = [0, 1, 2, 3, 4, 5, 6].reduce((a, n) => a + of(addDays(now, -n)), 0);
  const run = streak(byDay, now), reading = books.filter((b) => b.status === "reading");
  const finished = books.filter((b) => b.status === "done" && b.finished_on?.startsWith(today.slice(0, 4))).length;
  return card("📖", "독서", "/library/", `
    ${row("오늘 읽은 시간", minutes(of(now)))}
    ${row("지난 7일", `${minutes(week)}${run > 1 ? ` <small>· ${run}일째 이어 읽음</small>` : ""}`)}
    ${row("올해 다 읽은 책", `${finished}권`)}
    ${reading.length ? `<ul class="tlist">${reading.slice(0, 3).map((b) => `<li><span class="tag">읽는 중</span><span class="txt">${esc(b.title)}</span>${b.total_pages && b.progress_unit !== "percent" ? `<b>${b.progress ?? 0}/${b.total_pages}쪽</b>` : b.progress ? `<b>${b.progress}%</b>` : ""}</li>`).join("")}</ul>` : ""}`);
}

/* ---------- 그리기 ---------- */
async function draw() {
  if (!box) return;
  const today = kst();
  let sb = null, session = null;
  try { sb = await client(); session = (await sb.auth.getSession()).data.session; } catch { /* 연결 실패 → 로그인 안내 */ }
  const grid = box.querySelector(".tgrid");
  if (!session) grid.innerHTML = '<p class="tmuted">로그인하면 오늘의 돈, 근무, 일기, 습관, 독서를 여기에 모아 보여 줍니다</p>';
  else {
    grid.innerHTML = '<p class="tmuted">불러오는 중…</p>';
    const parts = await Promise.all([
      moneyCard(sb, today).catch(() => failed("💵", "돈", "/money/")),
      payCard(sb, today).catch(() => failed("💰", "근무", "/pay/")),
      diaryCards(sb, today).catch(() => failed("📝", "일기·글", "/saytqtul/")),
      bookCard(sb, today).catch(() => failed("📖", "독서", "/library/")),
    ]);
    grid.innerHTML = parts.flat().join("");
    syncMoney(sb, today.slice(0, 7)).then(async (changed) => {
      if (changed) box.querySelector(".tcard").outerHTML = await moneyCard(sb, today);
    }).catch(() => {});
  }
}

try { localStorage.removeItem("meiro-todomate"); } catch { /* 예전 투두메이트 연결은 쓰지 않으므로 지움 */ }
draw();
// 자정이 지나면 날짜가 바뀌므로 다시 그림
let day = kst();
setInterval(() => { if (kst() !== day) { day = kst(); draw(); } }, 60000);
