// 하루얼마 — 저장 (이 브라우저의 localStorage). 서버로 아무것도 보내지 않습니다.
import { isISO, addDays, addMonths, todayISO } from "./plan.js?v=4";

export const KEY = "haru-eolma:v1";

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function defaultState() {
  return {
    version: 1,
    balance: 0,
    balanceSetAt: null, // 처음 잔액을 적기 전에는 null → 시작 안내 화면
    buffer: 0, // 늘 남겨둘 돈
    unit: 100, // 하루 금액 반올림 단위
    period: { mode: "payday", incomeId: null, date: null },
    scheduled: [],
    entries: [],
    // $TDL 연동 중 잔액에 넣을 계좌. null 이면 자동 (적금·예금·보증금 통장은 뺌)
    useAccounts: null,
    theme: "auto",
  };
}

const int = (v, d = 0) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : d);
const str = (v, max = 60) => String(v ?? "").slice(0, max);

/** 밖에서 들어온 자료(가져오기, 옛 버전)를 안전한 모양으로 */
export function normalize(o) {
  const d = defaultState();
  if (!o || typeof o !== "object") return d;
  const s = {
    ...d,
    balance: int(o.balance),
    balanceSetAt: o.balanceSetAt ? str(o.balanceSetAt, 40) : null,
    buffer: Math.max(0, int(o.buffer)),
    unit: [1, 10, 100, 1000].includes(int(o.unit)) ? int(o.unit) : 100,
    theme: ["auto", "light", "dark"].includes(o.theme) ? o.theme : "auto",
    useAccounts: Array.isArray(o.useAccounts) ? o.useAccounts.slice(0, 50).map((x) => str(x, 64)) : null,
  };
  const p = o.period || {};
  s.period = {
    mode: ["payday", "month", "date"].includes(p.mode) ? p.mode : "payday",
    incomeId: p.incomeId ? str(p.incomeId, 64) : null,
    date: isISO(p.date) ? p.date : null,
  };
  s.scheduled = (Array.isArray(o.scheduled) ? o.scheduled : [])
    .filter((x) => x && isISO(x.date) && int(x.amount) > 0)
    .map((x) => ({
      id: x.id ? str(x.id, 64) : uid(),
      type: x.type === "in" ? "in" : "out",
      name: str(x.name) || (x.type === "in" ? "들어올 돈" : "나갈 돈"),
      amount: int(x.amount),
      date: x.date,
      repeat: ["none", "weekly", "monthly"].includes(x.repeat) ? x.repeat : "none",
      day: x.repeat === "monthly" ? Math.min(31, Math.max(1, int(x.day, Number(x.date.slice(8))))) : undefined,
    }));
  s.entries = (Array.isArray(o.entries) ? o.entries : [])
    .filter((x) => x && isISO(x.date) && Number.isFinite(Number(x.amount)))
    .map((x) => ({
      id: x.id ? str(x.id, 64) : uid(),
      type: ["spend", "income", "sched-in", "sched-out", "adjust"].includes(x.type) ? x.type : "spend",
      amount: int(x.amount),
      date: x.date,
      memo: str(x.memo, 80),
      created: int(x.created, 0),
    }));
  return s;
}

export function load(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(KEY);
    return raw ? normalize(JSON.parse(raw)) : defaultState();
  } catch {
    return defaultState();
  }
}

export function save(state, storage = globalThis.localStorage) {
  try {
    storage?.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function exportJSON(state) {
  return JSON.stringify({ app: "haru-eolma", exportedAt: new Date().toISOString(), ...state }, null, 2);
}

export function importJSON(text) {
  const o = JSON.parse(text);
  if (!o || typeof o !== "object" || !("scheduled" in o || "entries" in o || "balance" in o)) {
    throw new Error("하루얼마에서 내보낸 파일이 아니에요");
  }
  return normalize(o);
}

/** 둘러보기용 예시 자료 */
export function sampleState(today = todayISO()) {
  const s = defaultState();
  const d = (n) => addDays(today, n);
  const dayOf = (iso) => Number(iso.slice(8));
  const pay = addMonths(today.slice(0, 8) + "25", today.slice(8) >= "25" ? 1 : 0, 25);
  const inc = { id: uid(), type: "in", name: "월급", amount: 2600000, date: pay, repeat: "monthly", day: 25 };
  const card = d(5);
  s.balance = 820000;
  s.balanceSetAt = new Date().toISOString();
  s.buffer = 100000;
  s.period = { mode: "payday", incomeId: inc.id, date: null };
  s.scheduled = [
    inc,
    { id: uid(), type: "in", name: "중고거래 입금", amount: 45000, date: d(2), repeat: "none" },
    { id: uid(), type: "out", name: "카드값", amount: 380000, date: card, repeat: "monthly", day: dayOf(card) },
    { id: uid(), type: "out", name: "통신비", amount: 55000, date: d(8), repeat: "monthly", day: dayOf(d(8)) },
    { id: uid(), type: "out", name: "구독 서비스", amount: 13900, date: d(11), repeat: "monthly", day: dayOf(d(11)) },
    { id: uid(), type: "out", name: "적금", amount: 200000, date: pay, repeat: "monthly", day: 25 },
  ];
  const now = Date.now();
  s.entries = [
    { id: uid(), type: "spend", amount: 4800, date: today, memo: "커피", created: now },
    { id: uid(), type: "spend", amount: 9000, date: today, memo: "점심", created: now + 1 },
    { id: uid(), type: "spend", amount: 23000, date: d(-1), memo: "장보기", created: now - 86400000 },
    { id: uid(), type: "spend", amount: 1500, date: d(-1), memo: "버스", created: now - 86400000 + 1 },
    { id: uid(), type: "spend", amount: 16000, date: d(-2), memo: "저녁", created: now - 2 * 86400000 },
  ];
  return s;
}
