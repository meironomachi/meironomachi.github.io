import { test } from "node:test";
import assert from "node:assert/strict";
import * as P from "../js/plan.js";
import { normalize, importJSON, exportJSON, sampleState, load, save, defaultState } from "../js/store.js";

const base = (over = {}) => ({ ...defaultState(), balanceSetAt: "x", ...over });

test("날짜 계산", () => {
  assert.equal(P.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(P.addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(P.diffDays("2026-12-12", "2026-12-24"), 12);
  assert.equal(P.monthEnd("2028-02-03"), "2028-02-29");
  assert.equal(P.addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(P.addMonths("2026-02-28", 1, 31), "2026-03-31");
  assert.equal(P.addMonths("2026-12-25", 1), "2027-01-25");
  assert.equal(P.addMonths("2026-01-10", -1), "2025-12-10");
  assert.ok(P.isISO("2026-02-28"));
  assert.ok(!P.isISO("2026-02-30"));
});

test("금액 읽기", () => {
  assert.equal(P.parseAmount("35,000"), 35000);
  assert.equal(P.parseAmount("12000원"), 12000);
  assert.equal(P.parseAmount("3만"), 30000);
  assert.equal(P.parseAmount("3만5천"), 35000);
  assert.equal(P.parseAmount("3만 5000"), 35000);
  assert.equal(P.parseAmount("1억 2천만"), 120000000);
  assert.equal(P.parseAmount("2.5만"), 25000);
  assert.equal(P.parseAmount("천"), 1000);
  assert.equal(P.parseAmount("-5000"), -5000);
  assert.ok(Number.isNaN(P.parseAmount("abc")));
  assert.ok(Number.isNaN(P.parseAmount("")));
  assert.ok(Number.isNaN(P.parseAmount("3만x")));
});

test("반복 회차", () => {
  const m = { date: "2026-12-31", repeat: "monthly", day: 31 };
  assert.deepEqual(P.occurrences(m, "2026-12-01", "2027-03-31").map((o) => o.date), ["2026-12-31", "2027-01-31", "2027-02-28", "2027-03-31"]);
  const w = { date: "2026-12-01", repeat: "weekly" };
  const ws = P.occurrences(w, "2026-12-12", "2026-12-31");
  // 12/1, 12/8 은 지났는데 확인 안 함 → 오늘로 당겨 셈
  assert.deepEqual(ws.map((o) => o.date), ["2026-12-12", "2026-12-12", "2026-12-15", "2026-12-22", "2026-12-29"]);
  assert.equal(ws.filter((o) => o.overdue).length, 2);
  assert.deepEqual(P.occurrences({ date: "2027-01-05", repeat: "none" }, "2026-12-12", "2026-12-31"), []);
});

test("기간: 다음 월급 전날까지", () => {
  const s = base({ scheduled: [{ id: "a", type: "in", name: "월급", amount: 100, date: "2026-12-25", repeat: "monthly", day: 25 }] });
  assert.equal(P.periodEnd(s, "2026-12-12"), "2026-12-24");
  // 월급날 당일이면 다음 달 월급 전날까지
  assert.equal(P.periodEnd(s, "2026-12-25"), "2027-01-24");
  assert.equal(P.periodEnd({ ...s, period: { mode: "month" } }, "2026-12-12"), "2026-12-31");
  assert.equal(P.periodEnd({ ...s, period: { mode: "date", date: "2026-12-20" } }, "2026-12-12"), "2026-12-20");
  assert.equal(P.periodEnd({ ...s, period: { mode: "date", date: "2026-12-01" } }, "2026-12-12"), "2026-12-12");
  // 들어올 돈이 없으면 말일까지
  assert.equal(P.periodEnd(base(), "2026-12-12"), "2026-12-31");
});

test("기준 수입: 반복되는 것 중 가장 큰 것", () => {
  const s = base({ scheduled: [
    { id: "a", type: "in", amount: 900000, repeat: "none", date: "2026-12-14" },
    { id: "b", type: "in", amount: 300000, repeat: "monthly", date: "2026-12-20" },
    { id: "c", type: "in", amount: 2000000, repeat: "monthly", date: "2026-12-25" },
  ] });
  assert.equal(P.payIncome(s).id, "c");
  assert.equal(P.payIncome({ ...s, period: { mode: "payday", incomeId: "b" } }).id, "b");
});

test("예정이 없으면 잔액 ÷ 남은 날", () => {
  const s = base({ balance: 310000, period: { mode: "month" } });
  const r = P.computePlan(s, "2026-12-01");
  assert.equal(r.days, 31);
  assert.equal(r.daily, 10000);
  assert.equal(r.segments.length, 1);
});

test("남겨둘 돈과 나갈 돈을 빼고 나눔", () => {
  const s = base({
    balance: 500000, buffer: 100000, period: { mode: "date", date: "2026-12-21" },
    scheduled: [{ id: "x", type: "out", name: "카드값", amount: 100000, date: "2026-12-20", repeat: "none" }],
  });
  const r = P.computePlan(s, "2026-12-12"); // 10일
  assert.equal(r.days, 10);
  assert.equal(r.free, 300000);
  assert.equal(r.daily, 30000);
});

test("돈이 나중에 들어오면, 들어오기 전까지는 지금 잔액으로만 버팀", () => {
  const s = base({
    balance: 50000, period: { mode: "date", date: "2026-12-21" },
    scheduled: [{ id: "i", type: "in", name: "환급", amount: 450000, date: "2026-12-17", repeat: "none" }],
  });
  const r = P.computePlan(s, "2026-12-12");
  // 12~16일(5일)은 50,000원뿐 → 하루 10,000원. 17일부터 5일은 450,000원 → 하루 90,000원
  assert.equal(r.segments.length, 2);
  assert.equal(r.segments[0].daily, 10000);
  assert.equal(r.segments[0].to, "2026-12-16");
  assert.deepEqual(r.segments[0].reason, { kind: "in", names: ["환급"] });
  assert.equal(r.segments[1].daily, 90000);
  assert.equal(r.daily, 10000);
  // 계획대로 쓰면 끝날 잔액이 0 근처, 중간에도 음수가 되지 않음
  assert.ok(r.projection.every((p) => p.balance >= 0));
  assert.equal(r.projection.at(-1).balance, 0);
});

test("큰 돈이 일찍 나가면 그 전까지가 빠듯함", () => {
  const s = base({
    balance: 400000, period: { mode: "date", date: "2026-12-31" },
    scheduled: [
      { id: "o", type: "out", name: "월세", amount: 350000, date: "2026-12-14", repeat: "none" },
      { id: "i", type: "in", name: "용돈", amount: 300000, date: "2026-12-22", repeat: "none" },
    ],
  });
  const r = P.computePlan(s, "2026-12-12");
  // 12~21일(10일): 400,000 − 350,000 = 50,000 → 하루 5,000원
  assert.equal(r.daily, 5000);
  assert.equal(r.segments[0].to, "2026-12-21");
  assert.equal(r.segments[1].daily, 30000); // 22~31일 10일, 300,000원
  assert.equal(r.shortfall, null);
});

test("모자라면 하루 0원과 모자란 금액", () => {
  const s = base({
    balance: 100000, period: { mode: "date", date: "2026-12-20" },
    scheduled: [{ id: "o", type: "out", name: "월세", amount: 300000, date: "2026-12-15", repeat: "none" }],
  });
  const r = P.computePlan(s, "2026-12-12");
  assert.equal(r.daily, 0);
  assert.deepEqual(r.shortfall, { amount: 200000, date: "2026-12-15" });
});

test("오늘 쓴 돈은 오늘 몫에서 빠지고, 넘게 쓰면 내일부터 줄어듦", () => {
  const s = base({
    balance: 100000 - 30000, period: { mode: "date", date: "2026-12-21" },
    entries: [{ id: "e", type: "spend", amount: 30000, date: "2026-12-12", memo: "" }],
  });
  const r = P.computePlan(s, "2026-12-12");
  assert.equal(r.daily, 10000); // 아침 잔액 100,000 ÷ 10일
  assert.equal(r.todaySpent, 30000);
  assert.equal(r.todayLeft, -20000);
  assert.equal(r.tomorrowDaily, 7700); // 70,000 ÷ 9일 = 7,777 → 100원 단위 내림
});

test("반올림 단위", () => {
  const s = base({ balance: 100000, unit: 1000, period: { mode: "date", date: "2026-12-14" } });
  assert.equal(P.computePlan(s, "2026-12-12", 1000).daily, 33000);
  assert.equal(P.computePlan(s, "2026-12-12", 1).daily, 33333);
});

test("마지막 날이면 내일 금액 없음", () => {
  const r = P.computePlan(base({ balance: 5000, period: { mode: "date", date: "2026-12-12" } }), "2026-12-12");
  assert.equal(r.days, 1);
  assert.equal(r.daily, 5000);
  assert.equal(r.tomorrowDaily, null);
});

test("날짜별 묶기와 달 합계", () => {
  const es = [
    { id: 1, type: "spend", amount: 100, date: "2026-12-10" },
    { id: 2, type: "spend", amount: 200, date: "2026-12-11" },
    { id: 3, type: "income", amount: 1000, date: "2026-12-11" },
    { id: 4, type: "sched-out", amount: 500, date: "2026-12-11" },
    { id: 5, type: "spend", amount: 999, date: "2026-11-30" },
  ];
  const g = P.groupByDate(es);
  assert.equal(g[0].date, "2026-12-11");
  assert.equal(g[0].spent, 200);
  assert.deepEqual(P.monthSummary(es, "2026-12"), { spend: 300, fixedOut: 500, income: 1000, count: 4 });
});

test("저장: 이상한 자료는 걸러냄", () => {
  const s = normalize({
    balance: "12345.6", buffer: -5, unit: 7, theme: "neon",
    period: { mode: "??", date: "2026-02-31" },
    scheduled: [{ type: "out", amount: 0, date: "2026-12-12" }, { type: "in", name: "월급", amount: 10, date: "2026-12-25", repeat: "monthly" }, { amount: 5, date: "bad" }],
    entries: [{ amount: "x", date: "2026-12-12" }, { type: "hack", amount: 3, date: "2026-12-12" }],
  });
  assert.equal(s.balance, 12346);
  assert.equal(s.buffer, 0);
  assert.equal(s.unit, 100);
  assert.equal(s.theme, "auto");
  assert.equal(s.period.mode, "payday");
  assert.equal(s.period.date, null);
  assert.equal(s.scheduled.length, 1);
  assert.equal(s.scheduled[0].day, 25);
  assert.equal(s.entries.length, 1);
  assert.equal(s.entries[0].type, "spend");
});

test("내보내기 → 가져오기 하면 같음", () => {
  const s = sampleState("2026-12-12");
  const back = importJSON(exportJSON(s));
  assert.deepEqual(back, normalize(s));
  assert.throws(() => importJSON('{"hello":1}'));
});

test("localStorage 읽고 쓰기", () => {
  const mem = new Map();
  const st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.equal(load(st).balanceSetAt, null);
  const s = sampleState("2026-12-12");
  save(s, st);
  assert.equal(load(st).balance, s.balance);
  mem.set("haru-eolma:v1", "{broken");
  assert.equal(load(st).balance, 0);
});

test("예시 자료로 계산이 돌아감", () => {
  for (const day of ["2026-12-12", "2026-12-25", "2026-12-31", "2027-01-30"]) {
    const s = sampleState(day);
    const r = P.computePlan(s, day);
    assert.ok(r.days >= 1);
    assert.ok(r.daily >= 0);
    assert.ok(r.projection.length === r.days);
  }
});
