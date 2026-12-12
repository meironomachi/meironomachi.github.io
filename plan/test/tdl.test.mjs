// $TDL(가계부) 자료를 하루얼마 모양으로 옮기는 부분만 따로 검사한다.
// 네트워크·브라우저가 필요한 부분(connect·pull·쓰기)은 plan/tools/preview.mjs 로 본다.
import test from "node:test";
import assert from "node:assert/strict";
import { shape, fromTdl, TX, REC } from "../js/tdl.js";

const T = "2026-12-13";
const tx = (date, amount, place, extra = {}) =>
  ({ id: `${date}-${place}`, account_id: "a1", occurred_at: `${date}T09:00:00+09:00`, amount, place, memo: "",
     kind: amount < 0 ? "expense" : "income", planned: false, balance_after: null, pair_id: null,
     category_id: null, carry_month: null, recurring_id: null, recurring_month: null, ...extra });

const base = () => ({
  accounts: [{ id: "a1", name: "카카오뱅크", opening_balance: 1_000_000, sort: 0 },
             { id: "a2", name: "현금", opening_balance: 50_000, sort: 1 }],
  categories: [],
  recurring: [{ id: "r1", name: "월급", kind: "income", amount: 2_400_000, account_id: "a1", category_id: null, day: 25, start_month: "2025-01", end_month: null },
              { id: "r2", name: "월세", kind: "expense", amount: 550_000, account_id: "a1", category_id: null, day: 5, start_month: "2025-01", end_month: null }],
  txs: [tx("2026-12-03", -12_000, "김밥천국"), tx(T, -4_500, "스타벅스")],
});

test("잔액: 계좌 잔액을 모두 더한다", () => {
  const r = shape(base(), T);
  assert.equal(r.balance, 1_000_000 + 50_000 - 12_000 - 4_500);
});

test("내역: 실제로 오간 지출·수입만 오고, id 에 tx: 가 붙는다", () => {
  const raw = base();
  raw.txs.push(
    tx("2026-12-10", -300_000, "적금", { kind: "saving" }),      // 주머니 안 이동
    tx("2026-12-11", -50_000, "이체", { pair_id: "p1" }),         // 이체 반쪽
    tx("2026-12-20", -430_000, "카드값", { planned: true }),      // 예정
    tx("2026-12-01", 0, "이월", { kind: "carry", carry_month: "2026-12" }),
  );
  const r = shape(raw, T);
  assert.deepEqual(r.entries.map((e) => e.memo).sort(), ["김밥천국", "스타벅스"]);
  assert.ok(r.entries.every((e) => fromTdl(e.id) && e.id.startsWith(TX)));
  assert.deepEqual(r.entries.find((e) => e.memo === "스타벅스"), {
    id: TX + `${T}-스타벅스`, type: "spend", amount: 4_500, date: T,
    memo: "스타벅스", created: Date.parse(`${T}T09:00:00+09:00`),
  });
});

test("예정: 고정 항목은 다음 차례 한 번만, 예정 거래는 그대로", () => {
  const raw = base();
  raw.txs.push(tx("2026-12-28", -430_000, "카드값", { planned: true }));
  const r = shape(raw, T);
  assert.deepEqual(r.scheduled.map((s) => [s.id, s.date, s.type, s.amount]), [
    [REC + "r1", "2026-12-25", "in", 2_400_000],
    [REC + "r2", "2026-12-05", "out", 550_000],   // 아직 안 만들어진 이번 달 몫
    [TX + "2026-12-28-카드값", "2026-12-28", "out", 430_000],
  ]);
});

test("예정: 이미 거래로 만들어진 달은 건너뛰고 다음 달로", () => {
  const raw = base();
  raw.txs.push(tx("2026-12-05", -550_000, "월세", { recurring_id: "r2", recurring_month: "2026-12" }));
  const r = shape(raw, T);
  const rent = r.scheduled.find((s) => s.id === REC + "r2");
  assert.equal(rent.date, "2027-01-05");
  assert.equal(rent.month, "2027-01");
  // 만들어진 몫은 내역으로 넘어온다
  assert.ok(r.entries.some((e) => e.memo === "월세" && e.type === "spend"));
});

test("예정: 끝난 고정 항목은 오지 않는다", () => {
  const raw = base();
  raw.recurring[1].end_month = "2026-11";
  const r = shape(raw, T);
  assert.equal(r.scheduled.filter((s) => s.id === REC + "r2").length, 0);
});

test("예정: 저축 고정 항목도 나갈 돈으로 센다", () => {
  const raw = base();
  raw.recurring = [{ id: "r3", name: "청약", kind: "saving", amount: 100_000, account_id: "a1", category_id: null, day: 20, start_month: "2025-01", end_month: null }];
  const r = shape(raw, T);
  assert.deepEqual(r.scheduled.map((s) => [s.type, s.kind]), [["out", "saving"]]);
});

test("fromTdl: 하루얼마가 혼자 만든 id 와 구별한다", () => {
  assert.equal(fromTdl("tx:abc"), true);
  assert.equal(fromTdl("rec:1"), true);
  assert.equal(fromTdl("k3n2x"), false);
  assert.equal(fromTdl(undefined), false);
});
