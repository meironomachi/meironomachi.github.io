// 하루얼마 화면을 띄워 본다. 가짜 $TDL 자료를 넣고 크로미움으로 그린다.
//
//   python3 -m http.server 8080 &          (meironomachi.github.io 안에서)
//   node plan/tools/preview.mjs /                 ← $TDL 연동 상태
//   node plan/tools/preview.mjs /settings --local ← 연동 없이 (localStorage 단독)
//   node plan/tools/preview.mjs / --shot out.png
//
// tdl.js 의 window.__MONEY_TEST_CLIENT__ 훅으로 Supabase 자리를 바꿔 끼운다.
// 실제 자료는 건드리지 않는다.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const route = process.argv[2] ?? "/";
const shotAt = process.argv.indexOf("--shot");
const shot = shotAt > 0 ? process.argv[shotAt + 1] : null;
const local = process.argv.includes("--local");
const port = process.env.PORT ?? "8080";
const width = Number(process.argv[process.argv.indexOf("--w") + 1]) || 420;

const T = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const M = T.slice(0, 7);
const tx = (date, amount, place, extra = {}) =>
  ({ id: `${date}-${place}`, account_id: "a1", occurred_at: `${date}T09:00:00+09:00`, amount, place, memo: "",
     kind: amount < 0 ? "expense" : "income", planned: false, balance_after: null, source: null,
     pair_id: null, category_id: null, carry_month: null, recurring_id: null, recurring_month: null, ...extra });

const TABLES = {
  money_accounts: [{ id: "a1", name: "카카오뱅크", bank: "kakao", opening_balance: 1_200_000, sort: 0, saving_match: null },
                   { id: "a2", name: "현금", bank: "cash", opening_balance: 30_000, sort: 1, saving_match: null },
                   { id: "a3", name: "청년미래적금", bank: "hana", opening_balance: 3_000_000, sort: 2, saving_match: "청년미래적금" },
                   { id: "a4", name: "전세 보증금", bank: "etc", opening_balance: 20_000_000, sort: 3, saving_match: null }],
  money_categories: [{ id: "c1", name: "식비", kind: "expense", color: "#e8590c", sort: 0 }],
  money_transactions: [
    tx(`${M}-02`, 2_400_000, "급여"),
    tx(`${M}-03`, -12_000, "김밥천국"),
    tx(T, -4_500, "스타벅스"),
    tx(T, -9_800, "편의점"),
    // 예정으로 적어 둔 거래 (지난 날짜 하나 + 앞날 하나)
    tx(`${M}-01`, -88_000, "통신비", { planned: true }),
    tx(`${M}-28`, -430_000, "카드값", { planned: true }),
  ],
  money_recurring: [
    { id: "r1", name: "월급", kind: "income", amount: 2_400_000, account_id: "a1", category_id: null, day: 25, start_month: "2025-01", end_month: null },
    { id: "r2", name: "월세", kind: "expense", amount: 550_000, account_id: "a1", category_id: null, day: 5, start_month: "2025-01", end_month: null },
  ],
  money_rules: [], money_budgets: [], money_debts: [], money_debt_payments: [],
};

const b = await chromium.launch();
// $TDL 은 한국 날짜로 적는다. 브라우저도 같은 시간대로 둬야 ‘오늘’이 어긋나지 않는다
const p = await b.newPage({ viewport: { width, height: 1500 }, deviceScaleFactor: 2, timezoneId: "Asia/Seoul", locale: "ko-KR" });
const errs = [];
p.on("pageerror", (e) => errs.push("pageerror: " + e.message));
p.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text()); });

await p.addInitScript(`
  const LINK = ${JSON.stringify(!local)};
  if (LINK) try {
    localStorage.setItem("sb-eonixnwmqpiktmcaeznf-auth-token",
      JSON.stringify({ refresh_token: "preview", access_token: "preview", user: { id: "u1" } }));
  } catch (e) {}
  if (!LINK) try {
    localStorage.setItem("haru-eolma:v1", JSON.stringify({ version: 1, balance: 820000,
      balanceSetAt: new Date().toISOString(), buffer: 100000, unit: 100,
      period: { mode: "payday", incomeId: "s1", date: null },
      scheduled: [{ id: "s1", type: "in", name: "월급", amount: 2400000, date: "${T}".slice(0,8) + "25", repeat: "monthly", day: 25 }],
      entries: [{ id: "e1", type: "spend", amount: 4500, date: "${T}", memo: "커피", created: Date.now() }], theme: "auto" }));
  } catch (e) {}
  window.__TABLES = ${JSON.stringify(TABLES)};
  const rows = (t) => (window.__TABLES[t] ??= []);
  function builder(t) {
    const f = [];
    const keep = (r) => f.every(([k, v, op]) =>
      op === "gte" ? String(r[k]) >= String(v)
      : op === "lt" ? String(r[k]) < String(v)
      : op === "in" ? v.includes(r[k])
      : op === "is" ? (r[k] ?? null) === v
      : String(r[k] ?? "") === String(v));
    let op = "select", patch = null, add = null;
    const run = () => {
      if (op === "insert") { add.forEach((r, i) => rows(t).push({ id: "new-" + t + "-" + (rows(t).length + i), ...r })); return { data: [{ id: "new-" + t + "-0" }], error: null }; }
      if (op === "update") { rows(t).filter(keep).forEach((r) => Object.assign(r, patch)); return { data: null, error: null }; }
      if (op === "delete") { window.__TABLES[t] = rows(t).filter((r) => !keep(r)); return { data: null, error: null }; }
      return { data: rows(t).filter(keep), error: null };
    };
    const o = {
      select: () => o, order: () => o, or: () => o, not: () => o, limit: () => o, ilike: () => o,
      gte: (k, v) => (f.push([k, v, "gte"]), o), lt: (k, v) => (f.push([k, v, "lt"]), o),
      eq: (k, v) => (f.push([k, v, "eq"]), o), in: (k, v) => (f.push([k, v, "in"]), o),
      is: (k, v) => (f.push([k, v, "is"]), o),
      insert: (r) => { op = "insert"; add = Array.isArray(r) ? r : [r]; return o; },
      update: (pa) => { op = "update"; patch = pa; return o; },
      delete: () => { op = "delete"; return o; },
      range: (a) => Promise.resolve(a === 0 ? run() : { data: [], error: null }),
      maybeSingle: () => Promise.resolve({ data: run().data?.[0] ?? null, error: null }),
      single: () => Promise.resolve({ data: run().data?.[0] ?? null, error: null }),
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return o;
  }
  window.__MONEY_TEST_CLIENT__ = {
    from: builder,
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u1", email: "preview@example.com" } } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({}),
    },
  };
`);

await p.goto(`http://localhost:${port}/plan/#${route}`, { waitUntil: "networkidle" });
await p.waitForTimeout(1500);
const linesAt = process.argv.indexOf("--lines");
const lines = linesAt > 0 ? Number(process.argv[linesAt + 1]) : 60;
console.log((await p.innerText("body")).split("\n").filter(Boolean).slice(0, lines).join("\n"));
const htmlAt = process.argv.indexOf("--html");
if (htmlAt > 0) {
  const sel = process.argv[htmlAt + 1];
  console.log("\n--- " + sel + " ---");
  console.log(await p.$eval(sel, (e) => e.innerHTML).catch(() => "(없음)"));
}
if (shot) { await p.screenshot({ path: shot, fullPage: true }); console.log(`\n그림: ${shot}`); }
console.log(errs.length ? `\n에러:\n  ${errs.join("\n  ")}` : "\nJS 에러 없음");
await b.close();
process.exit(errs.length ? 1 : 0);
