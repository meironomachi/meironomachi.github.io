// 그 달 장부를 저절로 맞추는 일: 고정 수입·지출, 전월 이월금, PAY 급여. $TDL 과 meiro.kr 첫 화면(/today.js)이 함께 씀
// base = { accounts, categories, recurring }
import { recall, remember } from "../../meiro.js?v=1";
import { monthSummary as paySummary } from "../../pay/js/pay.js";
import { accountBalance, kstDay, monthRange, payNet, payPlan, recurringActive, recurringDueMonths, recurringTx, shiftMonth } from "./money.js?v=202701011710";

// Supabase는 한 번에 최대 1,000줄만 돌려줌 → 다 받을 때까지 나눠서 읽음
export async function selectAll(build, size = 1000) {
  const out = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await build().order("id").range(from, from + size - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < size) return out;
  }
}

/* ---------- 고정 수입·지출 ---------- */
/** 날짜가 지난 고정 항목을 내역으로 만듦. 같은 달에 두 번 만들지 않음 (이미 있으면 건너뜀) */
export async function materializeRecurring(sb, base) {
  if (!base.recurring.length) return false;
  const today = kstDay(new Date().toISOString());
  const data = await selectAll(() => sb.from("money_transactions").select("recurring_id, recurring_month").not("recurring_id", "is", null));
  const made = new Set((data ?? []).map((t) => `${t.recurring_id}|${t.recurring_month}`));
  const rows = base.recurring.flatMap((r) => recurringDueMonths(r, today).filter((m) => !made.has(`${r.id}|${m}`)).map((m) => recurringTx(r, m)));
  if (rows.length) await sb.from("money_transactions").insert(rows);
  return rows.length > 0;
}

/* ---------- 전월 이월금 ----------
   그 달 장부만 봐도 읽히도록, 달마다 계좌마다 '전월 이월금' 한 줄을 적어 둔다.
   금액은 그 달 1일 0시(한국) 직전까지의 그 계좌 잔액.
   이 줄은 계좌 잔액에 안 들어간다 (money.js 의 isReal 에서 뺌). 안 그러면 두 번 세진다.
   월 수입 합계에는 withCarry 로 넣는다.
   뒤늦게 지난달 내역을 가져오면 이월금도 달라지므로 그 달을 볼 때마다 다시 맞춘다. */
export async function syncCarry(sb, base, m) {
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
/** 급여 예정을 지운 달 기억 (이 기기) */
export const forgetPay = (from) => { remember(payOff(from), "1"); };
export async function syncPay(sb, base, m) {
  const from = shiftMonth(m, -1);
  const cat = base.categories.find((c) => c.kind === "income" && c.name === "급여");
  if (!cat || !base.accounts.length || recall(payOff(from)) || base.recurring.some((r) => r.category_id === cat.id && recurringActive(r, m))) return false;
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
