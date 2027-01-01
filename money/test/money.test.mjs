// 실행: node --test test/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseBankRows, parseAmount, parseKstDateTime, kstDay, kstMonth, monthRange, shiftMonth, importKey, classify, normalizePlace, ruleFits, DEFAULT_CATEGORIES,
  findCancelPairs, findTransferPairs, findManualMatch, fromScreenshotRows, parsePastedHistory, alignPdfRows, monthSummary, budgetStatus, budgetFor, budgetAmount, debtTotal, debtStatus, debtPayments, debtCandidates, debtExcluded, changeRate, spendRate, accountBalance, savingDeposits, inflowByCat, isSafebox, safeboxRows, safeboxBalance, safeboxMiscounted, safeboxByAccount, isSafeboxInterest, safeboxInterestRows, safeboxInterestTotal, safeboxFixes, effectiveKind, dailyFlow, frequentEntries, signedWon, isReal, debtText,
  payNet, payPlan, withCarry, CARRY_CAT,
} from "../js/money.js";

// 보내 주신 카카오뱅크 캡처와 같은 모양 (내용 칸은 예시)
const kakao = [
  ["카카오뱅크 거래내역"],
  ["조회기간", "2026.10.01 ~ 2026.10.31"],
  [],
  ["거래일시", "구분", "거래금액", "거래 후 잔액", "거래구분", "내용", "메모"],
  ["2026.10.01 00:05:06", "출금", "-9,900", "41,909", "체크카드결제", "넷플릭스", ""],
  ["2026.10.01 07:03:24", "입금", "300,000", "341,909", "일반입금", "엄마", "용돈"],
  ["2026.10.01 08:32:19", "출금", "-50,000", "291,909", "자동이체(기타)", "자유적금", ""],
  ["2026.10.01 10:01:08", "출금", "-13,800", "278,109", "체크카드결제", "올리브영", ""],
  ["2026.10.01 10:01:10", "입금", "13,800", "291,909", "체크카드(기타)", "올리브영", ""],
  ["2026.10.01 10:33:54", "출금", "-13,400", "278,509", "체크카드결제", "스타벅스", ""],
];

test("카카오뱅크 파일: 제목 줄을 찾고 금액·잔액·내용을 읽음", () => {
  const { error, items } = parseBankRows(kakao);
  assert.equal(error, null);
  assert.equal(items.length, 6);
  assert.deepEqual(items[0], { occurred_at: "2026-09-30T15:05:06.000Z", amount: -9900, balance_after: 41909, tx_type: "체크카드결제", place: "넷플릭스", memo: "" });
  assert.equal(items[1].amount, 300000);
  assert.equal(items[1].memo, "용돈");
});

test("출금액·입금액이 따로 있는 은행 파일도 읽음", () => {
  const { items } = parseBankRows([
    ["거래일자", "거래시간", "적요", "출금액", "입금액", "잔액", "거래내용"],
    ["2026-10-02", "13:00", "체크", "5,000", "0", "95,000", "편의점"],
    ["2026-10-03", "09:10:00", "이체", "", "20,000", "115,000", "홍길동"],
  ]);
  assert.deepEqual(items.map((t) => [t.amount, t.balance_after, t.place]), [[-5000, 95000, "편의점"], [20000, 115000, "홍길동"]]);
});

test("파일이 아니면 알려 줌", () => {
  assert.match(parseBankRows([["이름", "나이"], ["a", "1"]]).error, /찾지 못했습니다/);
});

test("금액·날짜 도우미", () => {
  assert.equal(parseAmount("-9,900"), -9900);
  assert.equal(parseAmount("1,000원"), 1000);
  assert.equal(parseAmount(""), null);
  assert.equal(parseKstDateTime("2026.10.01 07:03:24"), "2026-09-30T22:03:24.000Z");
  assert.equal(kstDay("2026-09-30T22:03:24.000Z"), "2026-10-01");
  assert.equal(kstMonth("2026-09-30T15:05:06.000Z"), "2026-10");
  assert.deepEqual(monthRange("2026-10"), ["2026-09-30T15:00:00.000Z", "2026-10-31T15:00:00.000Z"]);
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(signedWon(-13400), "−13,400원");
});

test("결제 뒤 바로 들어온 같은 금액은 취소 짝", () => {
  const items = parseBankRows(kakao).items.map((t) => ({ ...t, account_id: "k" }));
  const pairs = findCancelPairs(items);
  assert.equal(pairs.length, 1);
  assert.deepEqual(pairs[0].map((t) => t.amount), [-13800, 13800]);
});

test("다른 내 계좌로 10분 안에 같은 금액이 들어오면 이체 짝", () => {
  const txs = [
    { id: 1, account_id: "kakao", amount: -100000, occurred_at: "2026-10-05T03:00:00Z" },
    { id: 2, account_id: "hana", amount: 100000, occurred_at: "2026-10-05T03:00:40Z" },
    { id: 3, account_id: "hana", amount: 100000, occurred_at: "2026-10-05T05:00:00Z" }, // 시간이 멀어서 아님
  ];
  assert.deepEqual(findTransferPairs(txs).map(([o, i]) => [o.id, i.id]), [[1, 2]]);
});

test("손으로 넣은 거래와 파일의 같은 거래 맞추기", () => {
  const manuals = [
    { id: "m1", account_id: "k", amount: -13400, occurred_at: "2026-10-01T02:00:00Z" },
    { id: "m2", account_id: "k", amount: -13400, occurred_at: "2026-10-04T02:00:00Z" },
  ];
  const t = { account_id: "k", amount: -13400, occurred_at: "2026-10-01T01:33:54Z" };
  assert.equal(findManualMatch(t, manuals).id, "m1");
  assert.equal(findManualMatch(t, manuals, new Set(["m1"])), null);
});

test("분류: 내 규칙이 먼저, 적금은 저축, 입금은 수입", () => {
  const cats = [{ id: "c-cafe", name: "카페" }, { id: "c-save", name: "저축" }, { id: "c-pocket", name: "용돈" }];
  const rules = [{ place: normalizePlace("스타 벅스"), kind: "expense", category_id: "c-cafe" }];
  assert.deepEqual(classify({ amount: -13400, place: "스타벅스", tx_type: "체크카드결제" }, rules, cats), { kind: "expense", category_id: "c-cafe" });
  assert.deepEqual(classify({ amount: -50000, place: "자유적금", tx_type: "자동이체(기타)" }, [], cats), { kind: "saving", category_id: "c-save" });
  assert.equal(classify({ amount: 300000, place: "엄마", tx_type: "일반입금" }, [], cats).kind, "income");
});

test("한 달 요약은 이체·저축·취소를 지출에서 뺌", () => {
  const s = monthSummary([
    { kind: "income", amount: 300000 }, { kind: "expense", amount: -9900, category_id: "sub" }, { kind: "expense", amount: -13400, category_id: "cafe" },
    { kind: "saving", amount: -50000 }, { kind: "cancel", amount: -13800 }, { kind: "cancel", amount: 13800 }, { kind: "transfer", amount: -100000 },
  ]);
  assert.deepEqual(s, { income: 300000, expense: 23300, net: 276700, saving: 50000, byCat: { sub: 9900, cafe: 13400 } });
});

test("예산 상태, 지난달 대비, 계좌 잔액, 자주 쓰는 내역", () => {
  assert.equal(budgetStatus(70000, 100000).state, "ok");
  assert.equal(budgetStatus(85000, 100000).state, "warn");
  assert.equal(budgetStatus(120000, 100000).state, "over");
  assert.equal(changeRate(112, 100), 12);
  assert.equal(changeRate(5, 0), null);
});

test("수입 대비 지출 비율", () => {
  assert.equal(spendRate(720000, 1000000), 72);     // 수입의 72%를 씀
  assert.equal(spendRate(1200000, 1000000), 120);   // 수입보다 더 씀
  assert.equal(spendRate(0, 1000000), 0);
  assert.equal(spendRate(500000, 0), null);         // 수입이 없으면 비율을 낼 수 없음
  assert.equal(spendRate(0, 0), null);
  assert.equal(spendRate(333333, 1000000), 33);     // 반올림
  const acc = { id: "k", opening_balance: 0 };
  assert.equal(accountBalance(acc, [
    { account_id: "k", amount: -9900, balance_after: 41909, occurred_at: "2026-10-01T00:00:00Z" },
    { account_id: "k", amount: -3000, balance_after: null, occurred_at: "2026-10-02T00:00:00Z" },
  ]), 38909);
  assert.equal(accountBalance({ id: "cash", opening_balance: 50000 }, [{ account_id: "cash", amount: -4500, occurred_at: "2026-10-02T00:00:00Z" }]), 45500);
  const fq = frequentEntries([{ kind: "expense", place: "편의점", amount: -3000 }, { kind: "expense", place: "편의점", amount: -2500 }, { kind: "expense", place: "버스", amount: -1500 }]);
  assert.deepEqual(fq.map((f) => [f.place, f.n]), [["편의점", 2], ["버스", 1]]);
  assert.equal(importKey("k", { occurred_at: "x", amount: -1, balance_after: 5 }), "k|x|-1|5");
});

test("고정 수입·지출: 시작~끝 달, 날짜가 지난 달만 내역으로", async () => {
  const { recurringDay, recurringActive, recurringDueMonths, recurringTx, recurringTotals } = await import("../js/money.js");
  const allowance = { id: "r1", kind: "income", amount: 300000, day: 1, start_month: "2026-11", end_month: null, account_id: "k", category_id: "c", name: "용돈" };
  const rent = { id: "r2", kind: "expense", amount: 400000, day: 31, start_month: "2026-11", end_month: "2027-02", account_id: "k", category_id: "h", name: "월세" };
  assert.equal(recurringDay(rent, "2026-11"), "2026-11-30"); // 31일 → 30일까지인 달
  assert.equal(recurringDay(rent, "2027-02"), "2027-02-28");
  assert.equal(recurringActive(rent, "2027-02"), true);
  assert.equal(recurringActive(rent, "2027-03"), false);
  assert.equal(recurringActive(allowance, "2030-01"), true); // 끝 없음
  assert.deepEqual(recurringDueMonths(allowance, "2026-10-23"), []); // 아직 시작 전
  assert.deepEqual(recurringDueMonths(allowance, "2027-01-01"), ["2026-11", "2026-12", "2027-01"]);
  assert.deepEqual(recurringDueMonths(rent, "2026-12-15"), ["2026-11"]); // 12월 31일은 아직
  assert.deepEqual(recurringDueMonths(rent, "2027-05-01"), ["2026-11", "2026-12", "2027-01", "2027-02"]); // 2월에서 끝
  const t = recurringTx(rent, "2026-11");
  assert.deepEqual([t.amount, t.kind, t.occurred_at, t.recurring_month], [-400000, "expense", "2026-11-30T00:00:00.000Z", "2026-11"]);
  assert.equal(recurringTx(allowance, "2026-11").amount, 300000);
  assert.deepEqual(recurringTotals([allowance, rent], "2026-12"), { income: 300000, expense: 400000, saving: 0 });
  assert.deepEqual(recurringTotals([allowance, rent], "2027-03"), { income: 300000, expense: 0, saving: 0 });
});

test("수입·저축 목표", async () => {
  const { goalStatus, inflowByCat } = await import("../js/money.js");
  assert.equal(goalStatus(300000, 300000).state, "done");
  assert.equal(goalStatus(85000, 100000).state, "near");
  assert.equal(goalStatus(10, 100).state, "ok");
  assert.deepEqual(inflowByCat([{ kind: "income", amount: 300000, category_id: "pocket" }, { kind: "saving", amount: -50000, category_id: "save" }, { kind: "expense", amount: -1, category_id: "x" }]), { pocket: 300000, save: 50000 });
});

test("캡처에서 읽은 줄: 한국 시각으로, 겹친 줄은 하나만, 금액 없는 줄은 뺌", () => {
  const items = fromScreenshotRows([
    { date: "2026-10-28", time: "14:03", amount: -4500, counterparty: " 메가커피 ", balance_after: 120000, tx_type: "체크카드" },
    { date: "2026-10-28", time: "14:03", amount: -4500, counterparty: "메가커피", balance_after: 120000, tx_type: "체크카드" },
    { date: "2026-10-28", time: "", amount: 30000, counterparty: "홍길동", balance_after: null, tx_type: "" },
    { date: "2026-10-27", time: "09:00", amount: 0, counterparty: "?", balance_after: null, tx_type: "" },
    { date: "", time: "09:00", amount: -100, counterparty: "?", balance_after: null, tx_type: "" },
  ]);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], { occurred_at: "2026-10-28T05:03:00.000Z", amount: -4500, balance_after: 120000, tx_type: "체크카드", place: "메가커피", memo: "" });
  assert.equal(items[1].occurred_at, "2026-10-27T15:00:00.000Z");
  assert.equal(items[1].balance_after, null);
});

test("붙여넣기: 하나원큐 (날짜 줄 아래 시각, +/− 금액, 잔액, 메모)", () => {
  const text = `5:32
지금입장
거래내역조회
1개월 전체 최신순
2026.10.01~2026.10.30
잔액
13:29:25
체크카드
(주)맘스터치
-7,700원
0원
13:26:39
대체
김도현
+600원
7,700원
2026.10.26 (월)
21:51:00
대체
토스 김도현
-5,000원
20,000원
(비바리퍼블리카-오픈뱅킹)
16:42:28 대체
토스 김도현 -4,775원
25,000원
(비바리퍼블리카-오픈뱅킹)`;
  const rows = parsePastedHistory(text);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], { date: "", time: "13:29:25", amount: -7700, place: "(주)맘스터치", balance_after: 0, tx_type: "체크카드", memo: "" });
  assert.equal(rows[1].amount, 600);
  assert.deepEqual(rows[2], { date: "2026-10-26", time: "21:51:00", amount: -5000, place: "토스 김도현", balance_after: 20000, tx_type: "대체", memo: "비바리퍼블리카-오픈뱅킹" });
  assert.deepEqual([rows[3].time, rows[3].amount, rows[3].balance_after, rows[3].place], ["16:42:28", -4775, 25000, "토스 김도현"]);
});

test("붙여넣기: NH (줄마다 날짜·시각, 들어온 돈은 부호 없음, 금액 없는 끝 줄은 뺌)", () => {
  const text = `입출금 거래내역 조회
2026.10.16 15:11
김도현
-34,000원
0원
2026.10.16 15:06
김도현
34,000원
34,000원
2026.10.14 10:14
NHK패스환급
88,000원
88,000원
2026.10.01 17:49`;
  const rows = parsePastedHistory(text);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { date: "2026-10-16", time: "15:11", amount: -34000, place: "김도현", balance_after: 0, tx_type: "", memo: "" });
  assert.equal(rows[1].amount, 34000);
  assert.equal(rows[2].place, "NHK패스환급");
  // 같은 글자를 두 번 붙여도 한 번만
  assert.equal(parsePastedHistory(text + "\n" + text).length, 3);
});

test("PDF 거래내역서: 제목 줄 칸 위치로 나누고, 두 줄로 쓴 시각·내용은 위 거래에 붙임", () => {
  const L = (page, y, cells) => ({ page, y, h: 9, cells: cells.map(([x0, x1, text]) => ({ x0, x1, text })) });
  const head = (p, y) => L(p, y, [[30, 70, "거래일시"], [100, 130, "적요"], [170, 210, "출금(원)"], [240, 280, "입금(원)"], [310, 350, "잔액(원)"], [380, 420, "내용"]]);
  const lines = [
    L(1, 800, [[30, 200, "거래내역조회 (2026.10.01 ~ 2026.10.31)"]]),
    head(1, 760),
    L(1, 740, [[30, 75, "2026.10.16"], [100, 130, "체크카드"], [185, 210, "7,700"], [330, 350, "0"], [380, 440, "(주)맘스터치"]]),
    L(1, 730, [[30, 70, "15:11:02"], [380, 430, "강남점"]]),
    L(1, 715, [[30, 75, "2026.10.16"], [100, 130, "대체"], [262, 280, "600"], [318, 350, "7,700"], [380, 420, "김도현"]]),
    L(1, 705, [[30, 70, "13:26:39"]]),
    L(1, 40, [[200, 230, "1 / 2"]]),
    head(2, 760),
    L(2, 740, [[30, 75, "2026.10.14"], [100, 130, "타행입금"], [255, 280, "88,000"], [318, 350, "88,000"], [380, 440, "NHK패스환급"]]),
    L(2, 730, [[30, 70, "10:14:00"]]),
  ];
  const rows = alignPdfRows(lines);
  const { error, items } = parseBankRows(rows);
  assert.equal(error, null);
  assert.equal(items.length, 3);
  assert.deepEqual(items[0], { occurred_at: "2026-10-16T06:11:02.000Z", amount: -7700, balance_after: 0, tx_type: "체크카드", place: "(주)맘스터치 강남점", memo: "" });
  assert.equal(items[1].amount, 600);
  assert.equal(items[2].amount, 88000);
  assert.equal(items[2].occurred_at, "2026-10-14T01:14:00.000Z");
  assert.equal(alignPdfRows([L(1, 10, [[0, 10, "아무 글자"]])]), null);
});

test("PDF 거래내역서: 쪽마다 칸 위치가 달라도, 금액과 옆 칸 글자가 붙어 나와도 읽음", () => {
  const L = (page, y, cells) => ({ page, y, h: 9, cells: cells.map(([x0, x1, text]) => ({ x0, x1, text })) });
  const head = (p, dx) => L(p, 780, [[30 + dx, 70 + dx, "거래일시"], [170 + dx, 210 + dx, "출금(원)"], [240 + dx, 280 + dx, "입금(원)"], [310 + dx, 350 + dx, "잔액(원)"], [380 + dx, 420 + dx, "내용"]]);
  const rows = alignPdfRows([
    head(1, 0),
    L(1, 760, [[30, 75, "2026.10.15 00:16:23"], [180, 210, "12,900"], [320, 400, "7,100 (주)우아한형제들_"]]),
    head(2, 25),
    L(2, 760, [[55, 100, "2026.10.14 10:14:00"], [290, 300, "88,000"], [350, 375, "88,000"], [410, 460, "NHK패스환급"]]),
  ]);
  assert.deepEqual(rows.slice(1), [
    ["2026.10.15 00:16:23", "12,900", "", "7,100", "(주)우아한형제들_"],
    ["2026.10.14 10:14:00", "", "88,000", "88,000", "NHK패스환급"],
  ]);
});

test("하나은행처럼 '입출금' 칸이나 다른 칸에 입금·출금이 적혀 있어도 출금은 −", () => {
  const a = parseBankRows([
    ["거래일시", "입출금", "거래금액", "거래후잔액", "적요", "내용"],
    ["2026.10.16 15:11:02", "출금", "7,700", "0", "체크카드", "(주)맘스터치"],
    ["2026.10.16 13:26:39", "입금", "600", "7,700", "대체", "김도현"],
  ]);
  assert.deepEqual(a.items.map((t) => t.amount), [-7700, 600]);
  // 구분 칸 이름을 못 알아봐도, 줄 안에 '출금'만 적힌 칸이 있으면
  const b = parseBankRows([
    ["거래일시", "거래금액", "거래후잔액", "거래구분", "내용"],
    ["2026.10.16 15:11:02", "7,700", "0", "출금", "(주)맘스터치"],
    ["2026.10.16 13:26:39", "600", "7,700", "입금", "김도현"],
  ]);
  assert.deepEqual(b.items.map((t) => t.amount), [-7700, 600]);
});

test("붙여넣기·표 아닌 PDF: 따로 적힌 '출금'·'입금'을 따름", () => {
  const rows = parsePastedHistory(`2026.10.16 15:11:02\n출금\n(주)맘스터치\n7,700원\n0원\n2026.10.16 13:26:39 입금 김도현 600원 7,700원`);
  assert.deepEqual(rows.map((r) => [r.amount, r.place]), [[-7700, "(주)맘스터치"], [600, "김도현"]]);
});

test("하나은행: '내용' 칸이 없으면 '적요'를 거래 상대로", () => {
  const { items } = parseBankRows([
    ["거래일시", "적요", "출금(원)", "입금(원)", "거래후잔액(원)", "거래점"],
    ["2026.10.16 15:11:02", "(주)맘스터치", "7,700", "", "0", "본점"],
  ]);
  assert.equal(items[0].place, "(주)맘스터치");
  assert.equal(items[0].tx_type, "");
  // 내용 칸이 따로 있으면 적요는 거래구분 그대로
  const k = parseBankRows([["거래일시", "적요", "거래금액", "내용"], ["2026.10.16 15:11:02", "체크카드", "-7,700", "맘스터치"]]);
  assert.deepEqual([k.items[0].place, k.items[0].tx_type], ["맘스터치", "체크카드"]);
});

test("엑셀 비밀번호 풀기에 쓰는 SHA-512·SHA-1이 맞게 계산됨", async () => {
  const { HASH } = await import("../js/office-crypto.js");
  const { createHash } = await import("node:crypto");
  for (const n of [0, 3, 55, 56, 64, 111, 112, 128, 300]) {
    const m = new Uint8Array(n).map((_, i) => (i * 37 + 11) & 255);
    assert.equal(Buffer.from(HASH.SHA512(m)).toString("hex"), createHash("sha512").update(m).digest("hex"));
    assert.equal(Buffer.from(HASH.SHA1(m)).toString("hex"), createHash("sha1").update(m).digest("hex"));
  }
});

test("적요가 거래 상대인 파일(하나은행)과 거래 종류인 파일을 값으로 가려냄", () => {
  // 제목이 '적 요'처럼 띄어 써 있고, 의뢰인 칸이 따로 있어도 적요가 거래 상대
  const hana = parseBankRows([
    ["거 래 일 시", "적 요", "의뢰인/수취인", "출금(원)", "입금(원)", "거래후잔액(원)", "구분"],
    ["2026.10.16 15:11:02", "(주)맘스터치", "", "7,700", "", "0", "체크카드"],
    ["2026.10.16 13:26:39", "김도현", "김도현", "", "600", "7,700", "대체"],
    ["2026.10.15 00:16:23", "토스 김도현", "", "5,000", "", "7,100", "대체"],
  ]);
  assert.deepEqual(hana.items.map((t) => [t.place, t.amount]), [["(주)맘스터치", -7700], ["김도현", 600], ["토스 김도현", -5000]]);
  // 적요가 '체크카드·타행이체' 같은 말이면 지금처럼 거래 종류
  const other = parseBankRows([
    ["거래일시", "적요", "출금", "입금", "잔액", "내용"],
    ["2026.10.16 15:11:02", "체크카드", "7,700", "", "0", "맘스터치"],
    ["2026.10.16 13:26:39", "타행이체", "", "600", "7,700", "김도현"],
  ]);
  assert.deepEqual(other.items.map((t) => [t.place, t.tx_type]), [["맘스터치", "체크카드"], ["김도현", "타행이체"]]);
});

test("적금 계좌: 다른 통장의 '저축' 내역 중 이름이 맞는 것만큼 잔액이 늘어남", () => {
  const acc = { id: "s1", opening_balance: 100000, saving_match: "청년미래적금" };
  const txs = [
    { account_id: "h1", amount: -500000, kind: "saving", place: "청년 미래 적금", occurred_at: "2026-10-01T00:00:00Z" },
    { account_id: "h1", amount: -200000, kind: "saving", place: "자유적금", occurred_at: "2026-10-02T00:00:00Z" },
    { account_id: "h1", amount: -500000, kind: "transfer", place: "청년미래적금", pair_id: "p1", occurred_at: "2026-10-03T00:00:00Z" },
    { account_id: "h1", amount: -300000, kind: "transfer", place: "청년미래적금", occurred_at: "2026-10-04T00:00:00Z" },
    { account_id: "h1", amount: -500000, kind: "saving", place: "", tx_type: "청년미래적금", occurred_at: "2026-11-01T00:00:00Z" },
  ];
  assert.equal(savingDeposits(acc, txs).length, 3);
  assert.equal(accountBalance(acc, txs), 1400000);
  // 이름을 안 적은 계좌는 예전처럼
  assert.equal(accountBalance({ id: "s1", opening_balance: 100000 }, txs), 100000);
});

test("적금 계좌로 넣은 저축(짝): 통장 −, 적금 계좌 +, 저축 합계는 한 번만, 이름 매칭에서도 빠짐", () => {
  const txs = [
    { account_id: "h1", amount: -500000, kind: "saving", category_id: "c-young", place: "청년미래적금", pair_id: "p1", occurred_at: "2026-11-01T00:00:00+09:00" },
    { account_id: "s1", amount: 500000, kind: "saving", category_id: "c-young", place: "하나 월급통장", pair_id: "p1", occurred_at: "2026-11-01T00:00:00+09:00" },
    { account_id: "h1", amount: -300000, kind: "saving", category_id: "c-young", place: "", occurred_at: "2026-10-01T00:00:00+09:00" },
  ];
  assert.equal(monthSummary(txs.slice(0, 2)).saving, 500000);
  const cats = [{ id: "c-young", name: "청년미래적금" }];
  const acc = { id: "s1", opening_balance: 0, saving_match: "청년미래적금" };
  // 짝 있는 +50만은 계좌 내역으로, 짝 없는 −30만은 분류 이름으로 잡힘 → 80만
  assert.equal(accountBalance(acc, txs, cats), 800000);
  assert.equal(accountBalance({ id: "s1", opening_balance: 0 }, txs), 500000);
});

test("적금 계산: 엑셀 계산기(청년미래적금)와 같은 결과", async () => {
  const { savingPlan } = await import("../js/money.js");
  const plan = { start: "2026-06-30", months: 36, monthly: 500000, rate: 5, match: 6 };
  // 엑셀의 입금일 그대로 (13·25회차는 엑셀이 가입일 기준 날짜를 씀)
  const dates = ["2026-06-30"];
  for (let k = 0; k < 35; k++) { const d = new Date(Date.UTC(2026, 6 + k, 1)); dates.push(d.toISOString().slice(0, 10)); }
  dates[12] = "2027-06-30"; dates[24] = "2028-06-30";
  const r = savingPlan(plan, dates.map((date) => ({ date, amount: 500000 })), "2029-07-01");
  assert.equal(r.maturity, "2029-06-30");
  assert.equal(r.end.principal, 18000000);
  assert.equal(Math.round(r.end.match), 1080000);
  assert.equal(r.end.interest.toFixed(2), "1453767.12");
  assert.equal(r.end.matchInterest.toFixed(2), "81008.22");
  assert.equal(r.end.total.toFixed(2), "20614775.34");
});

test("적금 계산: 지금까지 넣은 것 + 남은 회차 예정, 기여금은 다음 달 15일부터", async () => {
  const { savingPlan } = await import("../js/money.js");
  const plan = { start: "2026-06-30", months: 36, monthly: 500000, rate: 5, match: 6 };
  const deps = [{ date: "2026-06-30", amount: 500000 }, { date: "2026-08-01", amount: 500000 }, { date: "2026-09-01", amount: 300000 }];
  const r = savingPlan(plan, deps, "2026-09-10");
  assert.equal(r.paidCount, 3);
  assert.equal(r.rows.filter((x) => x.planned).length, 0); // 앞으로 넣을 돈은 가정하지 않음
  assert.equal(r.now.principal, 1300000);
  assert.equal(r.now.match, 30000); // 6/30분 기여금은 7/15에 적립, 8/1분은 9/15(아직)
  assert.equal(r.end.principal, 1300000);
});

test("예정 내역은 합계·잔액·짝 찾기에서 빠지고, 적금 계산에서는 그 달의 예정 회차가 됨", async () => {
  const { savingPlan } = await import("../js/money.js");
  const txs = [
    { account_id: "a", amount: 300000, kind: "income", category_id: "c1", occurred_at: "2026-11-01T00:00:00Z" },
    { account_id: "a", amount: 2500000, kind: "income", category_id: "c1", occurred_at: "2026-11-25T00:00:00Z", planned: true },
    { account_id: "a", amount: -50000, kind: "expense", category_id: "c2", occurred_at: "2026-11-26T00:00:00Z", planned: true },
  ];
  assert.deepEqual([monthSummary(txs).income, monthSummary(txs).expense], [300000, 0]);
  assert.equal(accountBalance({ id: "a", opening_balance: 0 }, txs), 300000);
  assert.equal(inflowByCat(txs).c1, 300000);
  const plan = { start: "2026-06-30", months: 36, monthly: 500000, rate: 5, match: 6 };
  const r = savingPlan(plan, [{ date: "2026-06-30", amount: 500000 }, { date: "2026-12-03", amount: 700000, planned: true }], "2026-11-02");
  const dec = r.rows.filter((x) => x.date.startsWith("2026-12"));
  assert.deepEqual(dec.map((x) => [x.date, x.amount, x.planned, !!x.marked]), [["2026-12-03", 700000, true, true]]);
  assert.equal(r.now.principal, 500000);
});

test("잔액: 같은 시각 거래가 여러 건이면 잔액이 이어지는 순서로 마지막을 찾음", () => {
  const at = "2026-11-01T01:00:00.000Z";
  // 화면·DB 순서가 뒤섞여 있어도: 100,000 → (−3,000) 97,000 → (−7,000) 90,000
  const txs = [
    { account_id: "k", amount: -7000, balance_after: 90000, occurred_at: at },
    { account_id: "k", amount: -3000, balance_after: 97000, occurred_at: at },
    { account_id: "k", amount: 20000, balance_after: 100000, occurred_at: "2026-10-31T01:00:00.000Z" },
    { account_id: "k", amount: -1000, balance_after: null, occurred_at: "2026-11-02T01:00:00.000Z" },
  ];
  assert.equal(accountBalance({ id: "k", opening_balance: 0 }, txs), 89000);
  assert.equal(accountBalance({ id: "k", opening_balance: 0 }, [txs[1], txs[0], txs[2], txs[3]]), 89000);
});

test("날짜별 지출·수입: 이번 달은 오늘까지, 예정·이체·저축은 뺌", async () => {
  const { dailyFlow } = await import("../js/money.js");
  const at = (d) => new Date(Date.parse(`${d}T12:00:00+09:00`)).toISOString();
  const txs = [
    { kind: "expense", amount: -5000, occurred_at: at("2026-11-01") },
    { kind: "expense", amount: -3000, occurred_at: at("2026-11-01") },
    { kind: "income", amount: 300000, occurred_at: at("2026-11-03") },
    { kind: "saving", amount: -50000, occurred_at: at("2026-11-02") },
    { kind: "income", amount: 80000, occurred_at: at("2026-11-03"), planned: true },
    { kind: "expense", amount: -1, occurred_at: at("2026-10-31") },
  ];
  const d = dailyFlow(txs, "2026-11", "2026-11-03");
  assert.deepEqual(d.map((x) => [x.day.slice(8), x.out, x.in]), [["01", 8000, 0], ["02", 0, 0], ["03", 0, 300000]]);
  assert.equal(dailyFlow(txs, "2026-10", "2026-11-03").length, 31);
});

test("부채: 갚은 원금은 상환액에서 이자를 뺀 것, 최근 3개월 평균으로 다 갚는 달 추정", async () => {
  const { debtStatus } = await import("../js/money.js");
  const debt = { id: "d1", principal: 1000000 };
  const pays = [
    { debt_id: "d1", paid_on: "2026-08-10", amount: 110000, interest: 10000 },
    { debt_id: "d1", paid_on: "2026-09-10", amount: 110000, interest: 10000 },
    { debt_id: "d1", paid_on: "2026-10-10", amount: 110000, interest: 10000 },
    { debt_id: "d1", paid_on: "2026-11-02", amount: 50000, interest: 0 },
    { debt_id: "x", paid_on: "2026-11-02", amount: 999, interest: 0 },
  ];
  const r = debtStatus(debt, pays, "2026-11-04");
  assert.deepEqual([r.paidPrincipal, r.paidInterest, r.remaining, r.thisMonth], [350000, 30000, 650000, 50000]);
  assert.equal(r.ratio, 0.35);
  assert.equal(r.payoffMonth, "2027-06"); // 650,000 ÷ 100,000/월 → 7개월 뒤
  assert.equal(debtStatus(debt, [], "2026-11-04").payoffMonth, null);
});

test("월별 예산: 그 달 것이 있으면 그것, 없으면 기본", () => {
  const budgets = [
    { id: "a", category_id: null, month: null, amount: 800000 },      // 기본 전체
    { id: "b", category_id: null, month: "2026-12", amount: 1200000 },// 12월만 (명절)
    { id: "c", category_id: "food", month: null, amount: 300000 },
  ];
  assert.equal(budgetAmount(budgets, null, "2026-11"), 800000);   // 기본으로
  assert.equal(budgetAmount(budgets, null, "2026-12"), 1200000);  // 그 달 것으로
  assert.equal(budgetAmount(budgets, "food", "2026-12"), 300000); // 분류는 기본만 있음
  assert.equal(budgetAmount(budgets, "cafe", "2026-12"), undefined);
  // 기본이 없고 그 달 것만 있어도 된다
  assert.equal(budgetAmount([{ category_id: null, month: "2026-12", amount: 500 }], null, "2026-12"), 500);
  assert.equal(budgetAmount([{ category_id: null, month: "2026-12", amount: 500 }], null, "2026-11"), undefined);
});

test("월별 예산: month 칸이 없던 예전 자료도 기본으로 읽힌다", () => {
  const old = [{ id: "a", category_id: null, amount: 700000 }];   // month 칸 자체가 없음
  assert.equal(budgetAmount(old, null, "2026-11"), 700000);
});

test("갚아야 할 빚 합계", () => {
  const debts = [
    { id: "d1", name: "학자금", principal: 10000000, due_on: "2030-03-01" },
    { id: "d2", name: "전세", principal: 50000000, due_on: "2028-05-01" },
    { id: "d3", name: "다 갚음", principal: 1000000, closed: true },
  ];
  const pays = [
    { debt_id: "d1", paid_on: "2026-11-05", amount: 300000, interest: 50000 },
    { debt_id: "d2", paid_on: "2026-10-05", amount: 1000000, interest: 0 },
    { debt_id: "d3", paid_on: "2026-01-05", amount: 1000000, interest: 0 },
  ];
  const r = debtTotal(debts, pays, "2026-11-20");
  assert.equal(r.count, 2);                        // 다 갚은 것은 빼고
  assert.equal(r.remaining, 9750000 + 49000000);   // 원금에서 이자 뺀 상환액만큼 줄어듦
  assert.equal(r.thisMonth, 300000);               // 이번 달에 낸 돈 (이자 포함)
  assert.equal(r.nextDue, "2028-05-01");           // 가장 가까운 갚는 날
  assert.equal(r.each[0].debt.name, "전세");        // 많이 남은 것부터
});

test("갚아야 할 빚이 없으면 0", () => {
  const r = debtTotal([], [], "2026-11-20");
  assert.equal(r.count, 0);
  assert.equal(r.remaining, 0);
  assert.equal(r.nextDue, null);
});

/* ---------- 거래내역에서 부채 골라내기 ---------- */
const 거래 = (id, at, amount, place, tx_type = "") =>
  ({ id, occurred_at: at + "T09:00:00+09:00", amount, place, tx_type });

test("부채 상환이 거래내역에서 자동으로 붙는다", () => {
  const debt = { id: "d1", match: "한국장학재단" };
  const txs = [
    거래("t1", "2026-09-25", -150000, "한국장학재단"),
    거래("t2", "2026-10-25", -150000, "한국장학재단"),
    거래("t3", "2026-10-25", -8000, "한국장학재단 이자", "이자"),
    거래("t4", "2026-10-26", -4500, "카페"),            // 상관없는 거래
    거래("t5", "2026-10-01", 2000000, "한국장학재단"),  // 들어온 돈은 상환이 아님
  ];
  const got = debtPayments(debt, [], txs);
  assert.equal(got.length, 3);
  assert.deepEqual(got.map((p) => p.amount), [150000, 150000, 8000]);
  assert.equal(got.every((p) => p.auto), true);
  assert.equal(got.every((p) => p.debt_id === "d1"), true);
  // '이자'라고 찍힌 것만 이자로 본다
  assert.deepEqual(got.map((p) => p.interest), [0, 0, 8000]);
});

test("손으로 적으면서 거래를 이어 둔 것은 두 번 세지 않는다", () => {
  const debt = { id: "d1", match: "한국장학재단" };
  const txs = [거래("t1", "2026-10-25", -150000, "한국장학재단")];
  const manual = [{ id: "p1", debt_id: "d1", tx_id: "t1", paid_on: "2026-10-25", amount: 150000, interest: 20000 }];
  const got = debtPayments(debt, manual, txs);
  assert.equal(got.length, 1);
  assert.equal(got[0].interest, 20000);   // 손으로 적은 쪽(이자까지 나눈 것)이 남는다
});

test("곳 이름을 안 걸어 두면 손으로 적은 것만", () => {
  const debt = { id: "d1" };
  const txs = [거래("t1", "2026-10-25", -150000, "한국장학재단")];
  assert.equal(debtPayments(debt, [], txs).length, 0);
});

test("거래내역에서 부채 후보를 찾는다", () => {
  const txs = [
    거래("a1", "2026-08-25", -150000, "한국장학재단 학자금대출"),
    거래("a2", "2026-09-25", -150000, "한국장학재단 학자금대출"),
    거래("a3", "2026-10-25", -150000, "한국장학재단 학자금대출"),
    거래("b1", "2026-10-05", -300000, "국민은행 전세자금 원리금"),
    거래("b2", "2026-09-05", -300000, "국민은행 전세자금 원리금"),
    거래("c1", "2026-10-10", -5000, "편의점"),        // 단서 없음
    거래("d1", "2026-07-01", -20000, "무슨대출수수료"), // 한 번뿐이고 들어온 돈도 없음
  ];
  const got = debtCandidates(txs);
  assert.equal(got.length, 2);
  assert.equal(got[0].place, "국민은행 전세자금 원리금");  // 나간 돈이 많은 쪽 먼저
  assert.equal(got[0].out, 600000);
  assert.equal(got[1].payCount, 3);
  assert.equal(got[1].monthly, 150000);                 // 달마다 15만 원씩
  assert.equal(got[1].first, "2026-08-25");
  assert.equal(got[1].last, "2026-10-25");
});

test("빌린 돈이 들어온 흔적이 있으면 한 번만 나와도 후보", () => {
  const txs = [거래("x1", "2026-01-02", 10000000, "국민은행 대출실행")];
  const got = debtCandidates(txs);
  assert.equal(got.length, 1);
  assert.equal(got[0].borrowed, 10000000);
  assert.equal(got[0].payCount, 0);
});

test("이미 등록한 부채가 잡아가는 곳은 후보에서 뺀다", () => {
  const txs = [
    거래("a1", "2026-09-25", -150000, "한국장학재단 학자금대출"),
    거래("a2", "2026-10-25", -150000, "한국장학재단 학자금대출"),
  ];
  assert.equal(debtCandidates(txs, [{ id: "d1", match: "한국장학재단" }]).length, 0);
});

test("남은 빚 합계도 거래내역을 본다", () => {
  const debts = [{ id: "d1", name: "학자금", principal: 1000000, match: "한국장학재단" }];
  const txs = [
    거래("t1", "2026-10-25", -150000, "한국장학재단"),
    거래("t2", "2026-11-25", -150000, "한국장학재단"),
  ];
  const r = debtTotal(debts, [], "2026-11-26", txs);
  assert.equal(r.remaining, 700000);
  assert.equal(r.thisMonth, 150000);
});

test("곳이 맞아도 내가 뺀 거래는 안 센다", () => {
  const txs = [
    거래("t1", "2026-09-25", -150000, "한국장학재단"),
    거래("t2", "2026-10-25", -150000, "한국장학재단"),
  ];
  const debt = { id: "d1", match: "한국장학재단", tx_out: ["t2"] };
  const got = debtPayments(debt, [], txs);
  assert.deepEqual(got.map((p) => p.tx_id), ["t1"]);
  assert.deepEqual(debtExcluded(debt, txs).map((t) => t.id), ["t2"]);
});

test("곳이 안 맞아도 내가 넣은 거래는 센다", () => {
  const txs = [
    거래("t1", "2026-10-25", -150000, "한국장학재단"),
    거래("t2", "2026-10-26", -50000, "엄마"),
  ];
  const got = debtPayments({ id: "d1", match: "한국장학재단", tx_in: ["t2"] }, [], txs);
  assert.deepEqual(got.map((p) => p.amount), [150000, 50000]);
  assert.equal(got.find((p) => p.tx_id === "t2").picked, true);
});

test("곳을 안 걸어 두고 거래만 골라 넣어도 된다", () => {
  const txs = [
    거래("t1", "2026-10-25", -150000, "한국장학재단"),
    거래("t2", "2026-10-26", -50000, "엄마"),
  ];
  const got = debtPayments({ id: "d1", tx_in: ["t2"] }, [], txs);
  assert.deepEqual(got.map((p) => p.tx_id), ["t2"]);
});

test("뺀 거래가 넣은 거래보다 세다", () => {
  const txs = [거래("t1", "2026-10-25", -150000, "한국장학재단")];
  const got = debtPayments({ id: "d1", match: "한국장학재단", tx_in: ["t1"], tx_out: ["t1"] }, [], txs);
  assert.equal(got.length, 0);
});

test("전월 이월금 줄은 잔액과 합계에 두 번 세지 않는다", () => {
  const acc = { id: "a1", opening_balance: 0 };
  const txs = [
    { account_id: "a1", occurred_at: "2026-01-05T09:00:00+09:00", amount: 300000, kind: "income" },
    { account_id: "a1", occurred_at: "2026-01-20T09:00:00+09:00", amount: -120000, kind: "expense" },
  ];
  const before = accountBalance(acc, txs, []);
  const sumBefore = monthSummary(txs);
  // 2월 장부에 1월 말 잔액을 이월금으로 적어 둬도
  const withCarry = [...txs, { account_id: "a1", occurred_at: "2026-02-01T00:00:00+09:00",
    amount: before, kind: "carry", carry_month: "2026-02" }];
  assert.equal(accountBalance(acc, withCarry, []), before, "잔액이 그대로여야 한다");
  const s = monthSummary(withCarry);
  assert.deepEqual([s.income, s.expense, s.net], [sumBefore.income, sumBefore.expense, sumBefore.net]);
  assert.equal(isReal(withCarry.at(-1)), false);
});

test("부채 붙이기: 곳 말고 거래구분·메모에 적힌 이름도 잡는다", () => {
  const debt = { id: "d1", match: "한국장학재단", tx_out: [], tx_in: [] };
  const txs = [
    { id: "t1", occurred_at: "2026-01-25T09:00:00+09:00", amount: -150000, place: "한국장학재단", tx_type: "자동이체", memo: "" },
    { id: "t2", occurred_at: "2026-02-25T09:00:00+09:00", amount: -150000, place: "", tx_type: "한국장학재단 학자금", memo: "" },
    { id: "t3", occurred_at: "2026-03-25T09:00:00+09:00", amount: -150000, place: "자동이체", tx_type: "", memo: "한국 장학재단" },
    { id: "t4", occurred_at: "2026-04-25T09:00:00+09:00", amount: -150000, place: "엄마", tx_type: "이체", memo: "" },
  ];
  const got = debtPayments(debt, [], txs).map((p) => p.tx_id);
  assert.deepEqual(got, ["t1", "t2", "t3"], "곳·거래구분·메모 어디에 적혀 있어도 잡고, 상관없는 건 안 잡는다");
});

test("부채 붙이기: 띄어쓰기와 점은 무시한다", () => {
  const debt = { id: "d1", match: "국민은행 전세자금", tx_out: [], tx_in: [] };
  const txs = [{ id: "t1", occurred_at: "2026-01-02T09:00:00+09:00", amount: -300000,
                 place: "국민은행전세자금대출", tx_type: "", memo: "" }];
  assert.equal(debtPayments(debt, [], txs).length, 1);
});


/* 곳 이름만 보던 규칙이 부호를 무시해, '엄마' 에게서 용돈을 받아 생긴 수입 규칙이
   엄마에게 보낸 돈까지 수입으로 만들었다. 은행 파일을 부를 때마다 수입이 부풀었다 */
test("내 규칙: 부호가 어긋나면 쓰지 않는다", () => {
  const cats = DEFAULT_CATEGORIES.map((c, i) => ({ ...c, id: `c${i}` }));
  const cid = (n) => cats.find((c) => c.name === n)?.id ?? null;
  const rules = [
    { place: normalizePlace("엄마"), kind: "income", category_id: cid("용돈") },
    { place: normalizePlace("스타벅스"), kind: "expense", category_id: cid("카페") },
    { place: normalizePlace("자유적금"), kind: "saving", category_id: cid("저축") },
  ];
  const go = (place, amount, tx_type = "") => classify({ place, amount, tx_type }, rules, cats);

  // 부호가 맞으면 규칙 그대로
  assert.deepEqual(go("엄마", 300000), { kind: "income", category_id: cid("용돈") });
  assert.equal(go("스타벅스", -5000).kind, "expense");
  // 어긋나면 규칙을 버리고 부호대로 본다 (분류도 함께 버린다)
  assert.deepEqual(go("엄마", -50000), { kind: "expense", category_id: null });
  assert.equal(go("스타벅스", 5000).kind, "income");
  // 이체·저축은 양쪽 다 되므로 부호를 따지지 않는다
  assert.equal(go("자유적금", -50000).kind, "saving");
  assert.equal(go("자유적금", 50000).kind, "saving");
});

test("ruleFits: 지출·수입만 부호를 따진다", () => {
  assert.equal(ruleFits({ kind: "income" }, 100), true);
  assert.equal(ruleFits({ kind: "income" }, -100), false);
  assert.equal(ruleFits({ kind: "expense" }, -100), true);
  assert.equal(ruleFits({ kind: "expense" }, 100), false);
  for (const k of ["transfer", "saving", "cancel"]) {
    assert.equal(ruleFits({ kind: k }, 100), true);
    assert.equal(ruleFits({ kind: k }, -100), true);
  }
});

/* 빚으로 들어온 돈은 거래내역에 + 로 찍힌다. 그 합계가 빌린 금액이라,
   마이너스통장처럼 더 빌리면 남은 빚도 저절로 늘어나야 한다 */
test("빌린 금액: 거래내역의 + 합계를 쓰고, 없을 때만 적어 둔 원금", () => {
  const debt = { id: "d1", name: "마이너스통장", principal: 1000000, match: "국민은행", closed: false };
  const tx = (id, on, amount) => ({ id, occurred_at: `${on}T09:00:00+09:00`, amount,
    place: "국민은행", tx_type: "", memo: "", planned: false, kind: amount > 0 ? "income" : "expense" });
  const today = "2026-12-11";

  // + 가 하나도 없으면 적어 둔 원금을 쓴다
  let st = debtStatus(debt, [], today, []);
  assert.equal(st.borrowed, 1000000);
  assert.equal(st.fromTxs, false);
  assert.equal(st.remaining, 1000000);

  // 두 번 빌렸으면 합계가 빌린 금액 — 적어 둔 1,000,000 은 안 쓴다
  const txs = [tx("t1", "2026-03-02", 1000000), tx("t2", "2026-07-10", 500000)];
  st = debtStatus(debt, [], today, txs);
  assert.equal(st.borrowed, 1500000);
  assert.equal(st.fromTxs, true);
  assert.equal(st.remaining, 1500000);

  // 갚은 만큼 줄고 진행률도 빌린 금액 기준
  const pays = [{ id: "p1", debt_id: "d1", paid_on: "2026-08-01", amount: 300000, interest: 0 }];
  st = debtStatus(debt, pays, today, txs);
  assert.equal(st.remaining, 1200000);
  assert.equal(Math.round(st.ratio * 100), 20);

  // 내가 뺀 거래(tx_out)는 빌린 금액에서도 빠진다
  st = debtStatus({ ...debt, tx_out: ["t2"] }, [], today, txs);
  assert.equal(st.borrowed, 1000000);

  // 합계도 같은 값을 쓴다
  const tot = debtTotal([debt], pays, today, txs);
  assert.equal(tot.principal, 1500000);
  assert.equal(tot.remaining, 1200000);
});

/* ---------- 세이프박스 (카카오뱅크 통장 안의 저금통) ---------- */
const CATS = DEFAULT_CATEGORIES.map((c, i) => ({ ...c, id: `c${i}` }));
const savingCat = CATS.find((c) => c.name === "저축").id;
const sbox = (over) => ({ id: "x", account_id: "a1", occurred_at: "2026-12-10T09:00:00+09:00", amount: -100000, kind: "saving", tx_type: "", place: "세이프박스", memo: "", ...over });

test("세이프박스는 적요·내용·메모 어디에 적혀도 알아본다", () => {
  assert.ok(isSafebox({ place: "세이프박스" }));
  assert.ok(isSafebox({ tx_type: "세이프박스출금" }));
  assert.ok(isSafebox({ memo: "세이프 박스" }));
  assert.ok(isSafebox({ place: "SafeBox" }));
  assert.ok(!isSafebox({ place: "세이프웨이", tx_type: "체크카드" }));
  assert.ok(!isSafebox({}));
});

test("세이프박스는 지출이 아니라 저축으로 간다", () => {
  const got = classify({ amount: -100000, tx_type: "이체", place: "세이프박스" }, [], CATS);
  assert.equal(got.kind, "saving");
  assert.equal(got.category_id, savingCat);
});

test("세이프박스에서 꺼낸 돈도 수입이 되지 않는다", () => {
  assert.equal(classify({ amount: 100000, tx_type: "세이프박스", place: "" }, [], CATS).kind, "saving");
});

test("세이프박스를 지출로 잡아 둔 내 규칙이 있어도 저축으로 간다", () => {
  // 예전에 한 번 지출로 잡아 규칙이 생겨 버린 경우. 통장 안에서 옮긴 돈이므로 규칙보다 앞선다
  const rules = [{ place: normalizePlace("세이프박스"), kind: "expense", category_id: CATS[0].id }];
  assert.equal(classify({ amount: -100000, tx_type: "이체", place: "세이프박스" }, rules, CATS).kind, "saving");
});

test("한 달 합계: 세이프박스는 지출에 안 들어가고, 꺼낸 돈은 모은 돈에서 뺀다", () => {
  const txs = [
    sbox({ amount: -300000 }),
    sbox({ amount: 100000, occurred_at: "2026-12-20T09:00:00+09:00" }),
    { account_id: "a1", occurred_at: "2026-12-11T09:00:00+09:00", amount: -7100, kind: "expense", category_id: CATS[0].id, place: "가게" },
  ];
  const r = monthSummary(txs);
  assert.equal(r.expense, 7100);
  assert.equal(r.income, 0);
  assert.equal(r.saving, 200000); // 30만 넣고 10만 꺼냄
});

test("적금 계좌로 들어온 쪽(+)은 예전처럼 모은 돈에서 빼지 않는다", () => {
  // 세이프박스가 아닌 보통 저축 짝: 통장에서 −10만, 적금 계좌에 +10만
  const pid = "p1";
  const txs = [
    { account_id: "a1", occurred_at: "2026-12-05T09:00:00+09:00", amount: -100000, kind: "saving", place: "청년미래적금", pair_id: pid },
    { account_id: "a2", occurred_at: "2026-12-05T09:00:00+09:00", amount: 100000, kind: "saving", place: "생활비통장", pair_id: pid },
  ];
  assert.equal(monthSummary(txs).saving, 100000);
});

test("세이프박스에 모인 돈과 통장별 집계", () => {
  const txs = [
    sbox({ amount: -300000 }),
    sbox({ amount: -200000, occurred_at: "2026-12-15T09:00:00+09:00" }),
    sbox({ amount: 50000, occurred_at: "2026-12-20T09:00:00+09:00" }),
    sbox({ account_id: "a2", amount: -40000 }),
    { account_id: "a1", occurred_at: "2026-12-11T09:00:00+09:00", amount: -7100, kind: "expense", place: "가게" },
  ];
  assert.equal(safeboxBalance(txs), 490000);
  assert.equal(safeboxRows(txs).length, 4);
  assert.equal(safeboxRows(txs)[0].occurred_at, "2026-12-20T09:00:00+09:00"); // 최근 것부터
  const by = safeboxByAccount(txs);
  assert.deepEqual(by.map((x) => [x.account_id, x.amount, x.count]), [["a1", 450000, 3], ["a2", 40000, 1]]);
  assert.equal(by[0].last, "2026-12-20T09:00:00+09:00");
});

test("분류별 합계도 한 달 합계와 같은 값을 낸다", () => {
  const txs = [sbox({ amount: -300000, category_id: savingCat }), sbox({ amount: 100000, category_id: savingCat, occurred_at: "2026-12-20T09:00:00+09:00" })];
  assert.equal(inflowByCat(txs)[savingCat], monthSummary(txs).saving);
  assert.equal(inflowByCat(txs)[savingCat], 200000);
});

test("예정 내역은 세이프박스 셈에서 뺀다", () => {
  assert.equal(safeboxBalance([sbox({ amount: -300000, planned: true })]), 0);
});

test("지출로 잘못 들어가 있는 세이프박스 내역을 찾아낸다", () => {
  const txs = [sbox({ amount: -300000, kind: "expense" }), sbox({ amount: -200000 }), sbox({ amount: 50000, kind: "income" })];
  assert.equal(safeboxBalance(txs), 450000); // 종류와 상관없이 제대로 셈한다
  assert.deepEqual(safeboxMiscounted(txs).map((t) => t.kind).sort(), ["expense", "income"]);
});

/* ---------- 세이프박스 이자 ---------- */
// 이자는 입출금통장으로 들어오면서 줄에 '세이프박스' 가 같이 적힌다.
// 꺼낸 돈으로 보면 모인 돈이 이자만큼 적게 나온다.
const ints = (over) => ({ id: "i", account_id: "a1", occurred_at: "2026-12-31T23:59:00+09:00", amount: 27, kind: "income", tx_type: "세이프박스이자", place: "", memo: "", ...over });

test("세이프박스 이자는 오간 돈이 아니다", () => {
  assert.ok(isSafeboxInterest({ tx_type: "세이프박스이자" }));
  assert.ok(isSafeboxInterest({ place: "세이프박스", memo: "이자" }));
  assert.ok(!isSafebox({ tx_type: "세이프박스이자" }));
  assert.ok(isSafebox({ tx_type: "세이프박스" }));
  assert.ok(!isSafeboxInterest({ tx_type: "이자" })); // 세이프박스와 상관없는 이자
});

test("이자는 꺼낸 돈으로 빼지 않는다 — 모인 돈이 이자만큼 적게 나오던 문제", () => {
  const txs = [sbox({ amount: -300000 }), ints()];
  assert.equal(safeboxBalance(txs), 300000); // 299,973 이 아니다
  assert.equal(safeboxRows(txs).length, 1);
  assert.equal(safeboxInterestTotal(txs), 27);
});

test("세이프박스 이자는 저축이 아니라 수입으로 간다", () => {
  const got = classify({ amount: 27, tx_type: "세이프박스이자", place: "" }, [], CATS);
  assert.equal(got.kind, "income");
  assert.equal(got.category_id, CATS.find((c) => c.name === "기타 수입").id);
});

test("한 달 합계: 이자는 수입에 들어가고 모은 돈은 줄지 않는다", () => {
  const r = monthSummary([sbox({ amount: -300000 }), ints({ occurred_at: "2026-12-31T09:00:00+09:00" })]);
  assert.equal(r.saving, 300000);
  assert.equal(r.income, 27);
  assert.equal(r.expense, 0);
});

test("고칠 거리: 오간 돈은 저축으로, 이자는 수입으로", () => {
  const txs = [
    sbox({ amount: -300000, kind: "expense" }),   // 지출에 섞임
    sbox({ amount: -200000 }),                     // 이미 맞음
    ints({ kind: "saving" }),                      // 이자인데 저축으로 들어감
    ints({ occurred_at: "2026-11-30T23:59:00+09:00" }), // 이미 맞음
  ];
  const f = safeboxFixes(txs);
  assert.equal(f.toSaving.length, 1);
  assert.equal(f.toSaving[0].amount, -300000);
  assert.equal(f.toIncome.length, 1);
  assert.equal(f.toIncome[0].kind, "saving");
  assert.equal(safeboxBalance(txs), 500000); // 종류와 상관없이 제대로 셈한다
});

test("예정 이자는 셈에서 뺀다", () => {
  assert.equal(safeboxInterestTotal([ints({ planned: true })]), 0);
});

/* ---------- 저장된 종류를 고치지 않아도 합계가 맞아야 한다 ---------- */
// 예전에 가져온 내역은 지출·저축으로 저장돼 있다. 그걸 한꺼번에 바꾸지 않고도
// 합계가 맞도록, 합계를 낼 때 세이프박스 줄의 종류를 다시 본다.
test("합계용 종류: 저장된 값이 틀려도 세이프박스는 늘 제자리", () => {
  assert.equal(effectiveKind(sbox({ kind: "expense" })), "saving");
  assert.equal(effectiveKind(ints({ kind: "saving" })), "income");
  assert.equal(effectiveKind(ints({ kind: "income" })), "income");
  assert.equal(effectiveKind({ kind: "expense", place: "가게" }), "expense"); // 보통 내역은 그대로
});

test("지출로 저장돼 있어도 지출 합계에 들어가지 않는다", () => {
  const txs = [
    sbox({ amount: -300000, kind: "expense", category_id: CATS[0].id }), // 예전에 지출로 들어감
    ints({ kind: "saving", occurred_at: "2026-12-31T09:00:00+09:00" }),  // 예전에 저축으로 들어감
    { account_id: "a1", occurred_at: "2026-12-11T09:00:00+09:00", amount: -7100, kind: "expense", category_id: CATS[0].id, place: "가게" },
  ];
  const r = monthSummary(txs);
  assert.equal(r.expense, 7100);        // 세이프박스 30만이 빠졌다
  assert.equal(r.byCat[CATS[0].id], 7100);
  assert.equal(r.saving, 300000);
  assert.equal(r.income, 27);           // 이자는 수입
});

test("일별 흐름에도 세이프박스가 안 들어간다", () => {
  const txs = [sbox({ amount: -300000, kind: "expense" }), { account_id: "a1", occurred_at: "2026-12-10T09:00:00+09:00", amount: -7100, kind: "expense", place: "가게" }];
  const d = dailyFlow(txs, "2026-12", "2026-12-31").find((x) => x.day === "2026-12-10");
  assert.equal(d.out, 7100);
});

test("'자주 쓴 곳' 에도 세이프박스가 안 뜬다", () => {
  const txs = [sbox({ amount: -300000, kind: "expense" }), sbox({ amount: -200000, kind: "expense", occurred_at: "2026-12-11T09:00:00+09:00" })];
  assert.deepEqual(frequentEntries(txs).map((e) => e.place), []);
});

test("PAY 급여: 일당은 빼고, 손으로 적은 예정을 맞추고, 확정된 것은 그대로", () => {
  assert.equal(payNet({ byPlace: [{ place: { pay_kind: "hourly" }, net: 748460 }, { place: { pay_kind: "daily" }, net: 108360 }] }), 748460);
  const at = (s) => `${s}T03:00:00.000Z`, inc = (o) => ({ kind: "income", planned: false, source: "import", memo: "", ...o });
  const last = inc({ id: "l", amount: 748458, account_id: "a2", occurred_at: at("2026-12-10") });
  const run = (recent, net = 951600) => payPlan({ month: "2027-01", net, recent, categoryId: "c", accountId: "a1" });
  const made = run([last]).insert;
  assert.deepEqual([made.amount, made.account_id, made.occurred_at, made.planned, made.pay_month, made.memo], [951600, "a2", "2027-01-10T00:00:00.000Z", true, "2026-12", "PAY 12월 급여"]);
  assert.equal(run([]).insert.account_id, "a1");
  const noted = inc({ id: "n", amount: 915750, planned: true, source: "manual", occurred_at: at("2027-01-09") });
  assert.deepEqual(run([last, noted]), { id: "n", update: { amount: 951600, pay_month: "2026-12", memo: "PAY 12월 급여" } });
  const linked = { ...noted, pay_month: "2026-12" };
  assert.deepEqual(run([linked]), { id: "n", update: { amount: 951600 } });
  assert.equal(run([{ ...linked, amount: 951600 }]), null);
  assert.deepEqual(run([linked], 0), { remove: "n" });
  assert.equal(run([{ ...linked, planned: false }]), null);
  assert.deepEqual(run([inc({ id: "g", amount: 951598, occurred_at: at("2027-01-08") })]), { id: "g", update: { pay_month: "2026-12" } });
  // 은행 파일과 합치기: 금액이 조금 달라도 같은 급여, 많이 다르면 아님
  const row = { ...linked, amount: 951600, account_id: "a" };
  const bank = (amount, d) => ({ account_id: "a", amount, occurred_at: at(d) });
  assert.equal(findManualMatch(bank(951598, "2027-01-12"), [row])?.id, "n");
  assert.equal(findManualMatch(bank(107390, "2027-01-09"), [row]), null);
  assert.equal(findManualMatch(bank(951598, "2027-01-25"), [row]), null);
});

test("월 수입에는 쓸 수 있는 계좌의 이월금만 들어감", () => {
  const accounts = [{ id: "a", name: "통장" }, { id: "s", name: "하나", saving_match: "적금" }, { id: "d", name: "보증금" }];
  const carry = (account_id, amount) => ({ kind: "carry", account_id, amount, category_id: null, occurred_at: "2026-12-31T15:00:00.000Z", planned: false });
  const txs = [carry("a", 3967), carry("a", -1000), carry("s", 250000), carry("d", 1000000), { kind: "income", account_id: "a", amount: 10000, category_id: "c", occurred_at: "2027-01-02T03:00:00.000Z" },
    { kind: "expense", account_id: "a", amount: -5000, category_id: "f", occurred_at: "2027-01-02T03:00:00.000Z" }];
  const s = monthSummary(withCarry(txs, accounts));
  assert.deepEqual([s.income, s.expense, s.net], [12967, 5000, 7967]);
  assert.equal(CARRY_CAT.id, "carry");
  assert.equal(txs[0].kind, "carry"); // 원래 줄은 그대로
});
