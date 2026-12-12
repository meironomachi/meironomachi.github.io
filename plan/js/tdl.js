// 하루얼마 ↔ $TDL(가계부) 연결.
//
// 하루얼마는 장부를 따로 두지 않는다. 로그인돼 있으면 잔액·예정·내역을 모두
// $TDL 에서 끌어와 계산만 하고, 여기서 적은 돈은 $TDL 의 거래내역에 바로 적힌다.
// 로그인돼 있지 않으면 지금까지처럼 이 브라우저(localStorage)에만 저장한다.
//
// 잔액 셈(거래 후 잔액 기반)처럼 미묘한 규칙은 베끼지 않고 money.js 를 그대로 쓴다.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../../money/js/config.js?v=4";
import { accountBalance, isReal, kstDay, kstMonth, shiftMonth, recurringActive, recurringDay }
  from "../../money/js/money.js?v=4";

/** $TDL 에서 온 것임을 알리는 id 앞머리. 하루얼마가 혼자 만든 id 와 구별한다 */
export const TX = "tx:";
export const REC = "rec:";
export const fromTdl = (id) => String(id ?? "").startsWith(TX) || String(id ?? "").startsWith(REC);
const txId = (id) => String(id).slice(TX.length);

const REF = new URL(SUPABASE_URL).hostname.split(".")[0];
const AUTH_KEY = `sb-${REF}-auth-token`;

/** 로그인 흔적이 있나. 네트워크를 쓰지 않고 먼저 본다 (gate.js 와 같은 잣대) */
export function hasSession() {
  try {
    const s = JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
    return !!(s && s.refresh_token);
  } catch { return false; }
}

let sb = null;
let user = null;

export async function connect() {
  if (user) return user;
  if (!hasSession()) return null;
  try {
    sb = globalThis.__MONEY_TEST_CLIENT__ ?? (await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm"))
      .createClient(SUPABASE_URL, SUPABASE_ANON_KEY,
        { auth: { flowType: "pkce", detectSessionInUrl: false, persistSession: true } });
    const { data } = await sb.auth.getSession();
    user = data?.session?.user ?? null;
  } catch { user = null; }
  if (!user) sb = null;
  return user;
}

export const linked = () => !!user;

/** 1,000줄씩 끊어 다 받아 온다 ($TDL 과 같은 방식) */
async function selectAll(build, size = 1000) {
  const out = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await build().order("id").range(from, from + size - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < size) return out;
  }
}

/** 고정 항목의 다음 차례. 이미 거래로 만들어진 달은 건너뛴다 ($TDL 이 지난 달들을 자동으로 만든다) */
function nextRecurring(rec, today, made) {
  for (let k = -2; k < 24; k++) {
    const m = shiftMonth(today.slice(0, 7), k);
    if (!recurringActive(rec, m) || made.has(`${rec.id}|${m}`)) continue;
    const d = recurringDay(rec, m);
    if (d >= today || k >= 0) return { date: d, month: m };
  }
  return null;
}

/** 적금·예금·보증금처럼 '당장 쓸 돈'이 아닌 통장. $TDL 의 잣대에 보증금·청약을 더했다 */
export const isSavingAcc = (a) =>
  !!(a.saving_plan || a.saving_match || /적금|예금|저축|보증금|청약/.test(a.name ?? ""));

/**
 * $TDL 자료를 하루얼마 모양으로 옮긴다. 네트워크를 쓰지 않는 순수 함수라 따로 검사한다.
 * @param {{accounts:any[],categories:any[],recurring:any[],txs:any[]}} raw
 * @param {string[]|null} use 잔액에 넣을 계좌 id. null 이면 자동 (적금·보증금 통장은 뺌)
 */
export function shape({ accounts, categories, recurring, txs }, today, use = null) {
  // 잔액: 계좌마다 $TDL 의 셈을 그대로 쓰고 (예정·이월은 isReal 이 뺀다),
  // 그중 '당장 쓸 수 있는' 통장만 더한다
  const counts = (a) => (Array.isArray(use) ? use.includes(String(a.id)) : !isSavingAcc(a));
  const withBal = accounts.map((a) => ({ ...a, balance: Math.round(accountBalance(a, txs, categories)), counted: counts(a) }));
  const balance = withBal.filter((a) => a.counted).reduce((s, a) => s + a.balance, 0);
  const skipped = withBal.filter((a) => !a.counted).reduce((s, a) => s + a.balance, 0);

  // 예정 = 고정 수입·지출(매월) + 예정으로 적어 둔 거래(한 번)
  const scheduled = [];
  const made = new Set(txs.filter((t) => t.recurring_id).map((t) => `${t.recurring_id}|${t.recurring_month}`));
  for (const r of recurring) {
    const next = nextRecurring(r, today, made);
    if (!next) continue;
    scheduled.push({
      id: REC + r.id, type: r.kind === "income" ? "in" : "out",
      name: r.name, amount: Math.abs(r.amount), date: next.date, repeat: "monthly", day: r.day,
      month: next.month, accountId: r.account_id, categoryId: r.category_id, kind: r.kind,
    });
  }
  for (const t of txs) {
    if (!t.planned || t.kind === "carry" || t.pair_id) continue;
    scheduled.push({
      id: TX + t.id, type: t.amount > 0 ? "in" : "out",
      name: t.place || (t.amount > 0 ? "들어올 돈" : "나갈 돈"),
      amount: Math.abs(t.amount), date: kstDay(t.occurred_at), repeat: "none",
    });
  }

  // 내역 = 실제로 오간 지출·수입. 이체·저축은 내 주머니 안에서만 움직이므로 뺀다
  const entries = txs
    .filter((t) => isReal(t) && !t.pair_id && (t.kind === "expense" || t.kind === "income"))
    .map((t) => ({
      id: TX + t.id, type: t.kind === "income" ? "income" : "spend",
      amount: Math.abs(t.amount), date: kstDay(t.occurred_at),
      memo: t.place || t.memo || "", created: Date.parse(t.occurred_at) || 0,
    }));

  return { balance, skipped, scheduled, entries, accounts: withBal, categories };
}

/** $TDL 에서 받아 와 하루얼마 모양으로 옮긴다 */
export async function pull(today, use = null) {
  const [accRes, catRes, recRes, txs] = await Promise.all([
    sb.from("money_accounts").select("*").order("sort"),
    sb.from("money_categories").select("*"),
    sb.from("money_recurring").select("*"),
    selectAll(() => sb.from("money_transactions")
      .select("id, account_id, occurred_at, amount, kind, place, memo, planned, balance_after, source, pair_id, category_id, carry_month, recurring_id, recurring_month")),
  ]);
  if (accRes.error || recRes.error) throw accRes.error || recRes.error;
  return shape({ accounts: accRes.data ?? [], categories: catRes.data ?? [], recurring: recRes.data ?? [], txs }, today, use);
}

/* ---------- 쓰기 ---------- */

const atKst = (date) => new Date(Date.parse(`${date}T12:00:00+09:00`)).toISOString();

/** 하루얼마에서 적은 돈을 $TDL 거래내역에 넣는다 */
export async function addEntry(e, accountId) {
  const income = e.type === "income" || e.type === "sched-in";
  const { data, error } = await sb.from("money_transactions").insert({
    account_id: accountId, occurred_at: atKst(e.date),
    amount: income ? Math.abs(e.amount) : -Math.abs(e.amount),
    kind: income ? "income" : "expense",
    place: e.memo || (income ? "들어온 돈" : "쓴 돈"), memo: "",
  }).select("id").single();
  if (error) throw error;
  return TX + data.id;
}

export async function editEntry(id, e) {
  const income = e.type === "income" || e.type === "sched-in";
  const { error } = await sb.from("money_transactions").update({
    occurred_at: atKst(e.date),
    amount: income ? Math.abs(e.amount) : -Math.abs(e.amount),
    kind: income ? "income" : "expense",
    place: e.memo || (income ? "들어온 돈" : "쓴 돈"),
  }).eq("id", txId(id));
  if (error) throw error;
}

export async function removeEntry(id) {
  const { error } = await sb.from("money_transactions").delete().eq("id", txId(id));
  if (error) throw error;
}

/** 예정으로 적어 둔 거래를 '확정'한다 ($TDL 의 고치기 창 '확정' 과 같은 일) */
export async function confirmPlanned(id, { amount, date, income }) {
  const { error } = await sb.from("money_transactions").update({
    planned: false, occurred_at: atKst(date),
    amount: income ? Math.abs(amount) : -Math.abs(amount),
  }).eq("id", txId(id));
  if (error) throw error;
}

/** 고정 항목의 이번 차례를 거래로 적는다. recurring_id·recurring_month 를 함께 남겨야
 *  $TDL 이 같은 달을 또 만들지 않고, 하루얼마도 다음 달로 넘어간다 */
export async function logRecurring(rec, { amount, date }, accountId) {
  const income = rec.kind === "income";
  const { error } = await sb.from("money_transactions").insert({
    account_id: rec.accountId ?? accountId, occurred_at: atKst(date),
    amount: income ? Math.abs(amount) : -Math.abs(amount),
    kind: rec.kind === "saving" ? "saving" : income ? "income" : "expense",
    category_id: rec.categoryId ?? null,
    place: rec.name, memo: "고정",
    recurring_id: String(rec.id).replace(/^rec:/, ""), recurring_month: rec.month,
  });
  if (error) throw error;
}
