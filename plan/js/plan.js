// 하루얼마 — 계산만 하는 순수 함수 모음 (화면·저장과 무관, node --test 로 검사)
// 날짜는 모두 'YYYY-MM-DD' 문자열(브라우저 현지 날짜)로 다룹니다. 문자열 비교 = 날짜 비교.

export const pad = (n) => String(n).padStart(2, "0");

export function toISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function parseISO(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export const todayISO = (now = new Date()) => toISO(now);
export function isISO(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(parseISO(s)) === s;
}
export function addDays(s, n) {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}
/** b − a (일) */
export function diffDays(a, b) {
  return Math.round((parseISO(b) - parseISO(a)) / 86400000);
}
export const daysInMonth = (y, m) => new Date(y, m, 0).getDate(); // m: 1~12
export function monthEnd(s) {
  const [y, m] = s.split("-").map(Number);
  return `${y}-${pad(m)}-${pad(daysInMonth(y, m))}`;
}
/** n달 뒤. day(원래 날짜)가 그 달에 없으면 말일로 (31일 → 2월 28일 → 3월 31일) */
export function addMonths(s, n, day) {
  const [y, m, d] = s.split("-").map(Number);
  const want = day || d;
  const idx = y * 12 + (m - 1) + n;
  const yy = Math.floor(idx / 12);
  const mm = (idx % 12) + 1;
  return `${yy}-${pad(mm)}-${pad(Math.min(want, daysInMonth(yy, mm)))}`;
}

/* ---------- 금액 ---------- */

/** "35,000" "3만5천" "1억 2천만" "12000원" → 숫자. 읽을 수 없으면 NaN */
export function parseAmount(v) {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : NaN;
  let s = String(v ?? "").replace(/[,\s원₩]/g, "");
  if (!s) return NaN;
  let sign = 1;
  if (s[0] === "-" || s[0] === "−") { sign = -1; s = s.slice(1); }
  if (/^\d+(\.\d+)?$/.test(s)) return sign * Math.round(Number(s));
  const units = { 백: 100, 천: 1000, 만: 1e4, 억: 1e8 };
  const re = /(\d+(?:\.\d+)?)?(억|만|천|백)?/g;
  let total = 0, section = 0, used = "", m;
  while ((m = re.exec(s)) && m[0]) {
    used += m[0];
    const num = m[1] === undefined ? undefined : Number(m[1]);
    const u = m[2];
    if (!u) section += num;
    else if (u === "천" || u === "백") section += (num ?? 1) * units[u];
    else { total += (section + (num ?? 0) || 1) * units[u]; section = 0; }
  }
  if (used !== s) return NaN;
  return sign * Math.round(total + section);
}

export const won = (n) => `${Math.round(n).toLocaleString("ko-KR")}원`;
export const floorTo = (n, unit = 100) => Math.floor(n / unit) * unit;

/* ---------- 예정 항목 ---------- */
// item: { id, type: 'in'|'out', name, amount, date, repeat: 'none'|'weekly'|'monthly', day? }

export function nextDate(item, date) {
  if (item.repeat === "weekly") return addDays(date, 7);
  if (item.repeat === "monthly") return addMonths(date, 1, item.day || Number(item.date.slice(8)));
  return null;
}

/** start ~ end 사이에 생기는 예정 회차. 지난 날짜(아직 확인 안 함)는 start 날로 당겨 셈 */
export function occurrences(item, start, end, limit = 800) {
  const out = [];
  let d = item.date;
  for (let i = 0; d && d <= end && i < limit; i++) {
    out.push({ date: d < start ? start : d, orig: d, overdue: d < start });
    d = nextDate(item, d);
  }
  return out;
}

/** 다음 회차 (date 이후, date 포함 안 함) */
export function nextOccurrenceAfter(item, date) {
  let d = item.date;
  for (let i = 0; d && i < 800; i++) {
    if (d > date) return d;
    d = nextDate(item, d);
  }
  return null;
}

/* ---------- 기간 ---------- */

/** 기준 수입: 직접 고른 것 → 반복되는 들어올 돈 중 가장 큰 것 → 들어올 돈 중 가장 큰 것 */
export function payIncome(state) {
  const ins = state.scheduled.filter((s) => s.type === "in");
  const picked = ins.find((s) => s.id === state.period?.incomeId);
  if (picked) return picked;
  const big = (a, b) => b.amount - a.amount;
  return [...ins.filter((s) => s.repeat !== "none")].sort(big)[0] || [...ins].sort(big)[0] || null;
}

/** 계획 기간의 마지막 날 */
export function periodEnd(state, today) {
  const p = state.period || {};
  if (p.mode === "date" && isISO(p.date)) return p.date > today ? p.date : today;
  if (p.mode === "month") return monthEnd(today);
  // 기본: 다음 기준 수입이 들어오기 전날까지
  const inc = payIncome(state);
  const next = inc && nextOccurrenceAfter(inc, today);
  if (next) {
    const e = addDays(next, -1);
    return e > today ? e : today;
  }
  return monthEnd(today);
}

/* ---------- 내역 ---------- */
// entry: { id, type: 'spend'|'income'|'sched-in'|'sched-out'|'adjust', amount(+), date, memo }
// 잔액에 대한 부호: spend·sched-out 은 −, income·sched-in 은 +, adjust 는 amount 그대로(±)

export function entrySign(e) {
  if (e.type === "spend" || e.type === "sched-out") return -1;
  return 1;
}
export const entryDelta = (e) => entrySign(e) * e.amount;

export function spentOn(entries, date) {
  return entries.filter((e) => e.type === "spend" && e.date === date).reduce((a, e) => a + e.amount, 0);
}

/* ---------- 핵심 계산 ---------- */

/**
 * start 날부터 end 날까지, 시작 잔액 B0 에서 예정된 돈이 오가도
 * 잔액이 '남겨둘 돈' 아래로 떨어지지 않게 매일 쓸 수 있는 금액.
 *
 * 날마다 avail(d) = B0 + (d까지 들어올 돈) − (d까지 나갈 돈) − 남겨둘 돈
 * 하루 금액 x 는 모든 d 에서 x × (start~d 일수) ≤ avail(d) 를 만족해야 한다.
 * → 가장 빠듯한 날까지의 몫이 하루 금액. 그날 이후는 남은 것으로 다시 나눔(구간).
 */
export function project(state, start, end, B0, unit = 100) {
  const n = Math.max(0, diffDays(start, end) + 1);
  const buffer = Math.max(0, state.buffer || 0);
  const events = [];
  for (const item of state.scheduled) {
    for (const o of occurrences(item, start, end)) {
      events.push({ id: item.id, name: item.name, type: item.type, amount: item.amount, repeat: item.repeat, ...o });
    }
  }
  events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.type === "in" ? -1 : 1));

  const avail = [];
  const flows = [];
  let cin = 0, cout = 0, ei = 0;
  for (let i = 0; i < n; i++) {
    const d = addDays(start, i);
    let din = 0, dout = 0;
    while (ei < events.length && events[ei].date === d) {
      const e = events[ei++];
      if (e.type === "in") din += e.amount; else dout += e.amount;
    }
    cin += din; cout += dout;
    flows.push({ date: d, in: din, out: dout });
    avail.push(B0 + cin - cout - buffer);
  }

  // 구간 나누기
  const segments = [];
  let s = 0, used = 0;
  while (s < n) {
    let best = Infinity, bi = n - 1;
    for (let i = s; i < n; i++) {
      const rate = (avail[i] - used) / (i - s + 1);
      // 같은 몫이면 더 늦은 날까지 한 구간으로
      if (rate < best - 1e-9) { best = rate; bi = i; } else if (rate <= best + 1e-9) bi = i;
    }
    const daily = Math.max(0, floorTo(best, unit));
    const days = bi - s + 1;
    const last = segments[segments.length - 1];
    if (last && last.daily === daily) { last.to = addDays(start, bi); last.days += days; }
    else segments.push({ from: addDays(start, s), to: addDays(start, bi), days, daily });
    used += daily * days;
    s = bi + 1;
  }
  // 구간이 끝나는 까닭: 그날 나가는 돈, 또는 다음 날 들어오는 돈
  for (const seg of segments) {
    if (seg.to === end) { seg.reason = null; continue; }
    const outs = events.filter((e) => e.date === seg.to && e.type === "out");
    const ins = events.filter((e) => e.date === addDays(seg.to, 1) && e.type === "in");
    seg.reason = outs.length ? { kind: "out", names: outs.map((e) => e.name) }
      : ins.length ? { kind: "in", names: ins.map((e) => e.name) } : null;
  }

  // 하루 금액대로 쓴다고 할 때 날마다 잔액
  const projection = [];
  let spent = 0, k = 0, segLeft = segments[0]?.days ?? 0;
  for (let i = 0; i < n; i++) {
    while (segLeft === 0 && k < segments.length - 1) segLeft = segments[++k].days;
    spent += segments[k]?.daily ?? 0;
    segLeft--;
    projection.push({ date: flows[i].date, balance: avail[i] + buffer - spent, in: flows[i].in, out: flows[i].out });
  }

  // 모자람: 하루도 안 쓰는데 남겨둘 돈 아래로 떨어지는 날
  let minI = -1;
  for (let i = 0; i < n; i++) if (avail[i] < 0 && (minI < 0 || avail[i] < avail[minI])) minI = i;
  const shortfall = minI >= 0 ? { amount: -avail[minI], date: addDays(start, minI) } : null;

  const totalIn = events.filter((e) => e.type === "in").reduce((a, e) => a + e.amount, 0);
  const totalOut = events.filter((e) => e.type === "out").reduce((a, e) => a + e.amount, 0);

  return {
    start, end, days: n, B0, buffer, events, totalIn, totalOut,
    free: B0 + totalIn - totalOut - buffer,
    daily: segments[0]?.daily ?? 0,
    segments, projection, shortfall,
  };
}

/** 화면에 필요한 것 한꺼번에 */
export function computePlan(state, today, unit = 100) {
  const end = periodEnd(state, today);
  const todaySpent = spentOn(state.entries, today);
  // 오늘 이미 쓴 돈은 오늘 몫에서 빼야 하므로, 오늘 아침 잔액(지금 잔액 + 오늘 쓴 돈)으로 계산
  const r = project(state, today, end, state.balance + todaySpent, unit);
  const tomorrow = addDays(today, 1);
  const next = end >= tomorrow ? project(state, tomorrow, end, state.balance, unit) : null;
  const overdue = state.scheduled
    .filter((s) => s.date < today)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    ...r,
    today,
    balance: state.balance,
    todaySpent,
    todayLeft: r.daily - todaySpent,
    tomorrowDaily: next ? next.daily : null,
    overdue,
    income: payIncome(state),
  };
}

/** 앞으로 다가올 예정 회차 (확인용 목록) */
export function upcoming(state, today, days = 45) {
  const end = addDays(today, days);
  const list = [];
  for (const item of state.scheduled) {
    for (const o of occurrences(item, today, end, 60)) list.push({ item, ...o });
  }
  return list.sort((a, b) => (a.orig < b.orig ? -1 : a.orig > b.orig ? 1 : 0));
}

/** 내역을 날짜별로 (최근 날짜 먼저) */
export function groupByDate(entries) {
  const map = new Map();
  for (const e of [...entries].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.created || 0) - (a.created || 0)))) {
    if (!map.has(e.date)) map.set(e.date, []);
    map.get(e.date).push(e);
  }
  return [...map].map(([date, items]) => ({
    date, items,
    spent: items.filter((e) => e.type === "spend").reduce((a, e) => a + e.amount, 0),
  }));
}

export function monthSummary(entries, ym) {
  const xs = entries.filter((e) => e.date.startsWith(ym));
  const sum = (t) => xs.filter((e) => t.includes(e.type)).reduce((a, e) => a + e.amount, 0);
  return { spend: sum(["spend"]), fixedOut: sum(["sched-out"]), income: sum(["income", "sched-in"]), count: xs.length };
}
