// $TDL 가계부 규칙: 은행 파일 읽기, 취소·이체 판별, 겹침 처리, 월 합계, 예산

/* 종류: 지출·수입만 합계에 들어가고, 이체·저축·취소는 따로 */
export const KINDS = [
  { id: "expense", name: "지출" },
  { id: "income", name: "수입" },
  { id: "transfer", name: "이체" },
  { id: "saving", name: "저축" },
  { id: "cancel", name: "취소" },
  // 전월 이월금. 달마다 계좌별로 한 줄씩 저절로 적히고, 손으로 만들지 않는다.
  // 잔액·합계에는 안 들어간다 (isReal 에서 뺌) — 안 그러면 두 번 세진다
  { id: "carry", name: "이월" },
];
export const kindName = (id) => KINDS.find((k) => k.id === id)?.name ?? "";

export const DEFAULT_CATEGORIES = [
  ["식비", "expense", "#e8590c"], ["카페", "expense", "#a0522d"], ["교통", "expense", "#1c7ed6"], ["쇼핑", "expense", "#d6336c"],
  ["문화", "expense", "#7048e8"], ["교육", "expense", "#2f9e44"], ["구독", "expense", "#0c8599"], ["통신", "expense", "#5c7cfa"],
  ["의료", "expense", "#e03131"], ["기타", "expense", "#868e96"],
  ["용돈", "income", "#2b8a3e"], ["급여", "income", "#087f5b"], ["기타 수입", "income", "#74b816"],
  ["이체", "transfer", "#868e96"], ["저축", "saving", "#0031b0"],
].map(([name, kind, color], i) => ({ name, kind, color, sort: i }));

export const BANKS = [
  { id: "kakao", name: "카카오뱅크" },
  { id: "hana", name: "하나은행" },
  { id: "nh", name: "농협은행" },
  { id: "sc", name: "SC제일은행" },
  { id: "kakaopay", name: "카카오페이" },
  { id: "cash", name: "현금" },
  { id: "etc", name: "기타" },
];

/* ---------- 날짜 (한국 시간) ---------- */
const KST = 9 * 3600 * 1000;
const pad = (n) => String(n).padStart(2, "0");
/** 한국 시간 기준 YYYY-MM-DD */
export function kstDay(iso) {
  const d = new Date(Date.parse(iso) + KST);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export const kstMonth = (iso) => kstDay(iso).slice(0, 7);
/** 그 달의 시작과 다음 달 시작 (ISO) */
export function monthRange(month) {
  const [y, m] = month.split("-").map(Number);
  return [new Date(Date.UTC(y, m - 1, 1) - KST).toISOString(), new Date(Date.UTC(y, m, 1) - KST).toISOString()];
}
export function shiftMonth(month, n) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}
/** "2026.10.01 07:03:24" 같은 한국 시각 글자 → ISO */
export function parseKstDateTime(s) {
  const m = String(s ?? "").trim().match(/^(\d{4})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})일?\.?(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return null;
  const [, y, mo, d, h = 0, mi = 0, s2 = 0] = m;
  return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s2) - KST).toISOString();
}

/* ---------- 금액 ---------- */
export function parseAmount(v) {
  if (typeof v === "number") return Math.round(v);
  const s = String(v ?? "").replace(/[,\s원₩]/g, "");
  if (!s || !/^[-+]?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(Number(s));
}
export const won = (n) => `${Math.round(n).toLocaleString("ko-KR")}원`;
export const signedWon = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(Math.round(n)).toLocaleString("ko-KR")}원`;

/* ---------- 은행 파일 읽기 ---------- */
// 제목 줄을 찾아 칸 이름으로 읽음. 카카오뱅크: 거래일시 | 구분 | 거래금액 | 거래 후 잔액 | 거래구분 | 내용 | 메모
// 다른 은행처럼 출금액·입금액이 따로 있는 파일도 읽음
const H = {
  date: /^(거래\s*일시|거래\s*일자|거래일|일시|날짜|거래\s*날짜)$/,
  time: /^(거래\s*시간|시간)$/,
  dir: /^(구분|입출금\s*구분|입출\s*구분|입\s*\/\s*출금?|입출금|입출|입금\s*\/\s*출금|거래\s*유형)$/,
  amount: /^(거래\s*금액|금액)$/,
  out: /^(출금\s*(액|금액)?|찾으신\s*금액|지급\s*금액)(\(원\))?$/,
  in: /^(입금\s*(액|금액)?|맡기신\s*금액)(\(원\))?$/,
  balance: /^(거래\s*후\s*잔액|잔액|거래후잔액)(\(원\))?$/,
  txType: /^(거래\s*구분|적요|거래\s*종류)$/,
  place: /^(내용|거래\s*내용|기재\s*내용|거래\s*기록\s*사항|기록\s*사항|통장\s*표시\s*내용|거래처|가맹점(명)?|받는\s*분|보낸\s*분|상대\s*(계좌)?\s*(예금주)?(명)?|의뢰인|수취인)$/,
  memo: /^(메모|비고)$/,
};
const DIR_ONLY = /^(입금|출금|지급|입|출)$/;
// 거래 종류로 쓰이는 말 (적요가 거래 종류인지 거래 상대인지 가를 때)
const TYPE_WORD = /^(체크카드|신용카드|카드|대체|이체|자동이체|타행이체|당행이체|타행입금|당행입금|입금|출금|지급|ATM|CD|현금|급여|이자|결제|환불|취소|오픈뱅킹|인터넷|인터넷뱅킹|모바일|모바일뱅킹|스마트폰|폰뱅킹|펌뱅킹|CMS|송금|간편결제|.{0,6}(이체|입금|출금|결제|송금|뱅킹|카드))(\(.*\))?$/i;
const OUT_WORD = /출금|지급|^출$/, IN_WORD = /입금|^입$/;
const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

/** 시트의 행들(글자 배열) → 거래 목록 [{occurred_at, amount, balance_after, tx_type, place, memo}] */
export function parseBankRows(rows) {
  // 칸 이름은 띄어쓰기를 빼고 비교 ("적 요", "거 래 일 시" 같은 제목도 있음)
  const tight = (c) => clean(c).replace(/\s+/g, "");
  const headerIdx = rows.findIndex((r) => r.some((c) => H.date.test(tight(c))) && r.some((c) => H.amount.test(tight(c)) || H.out.test(tight(c))));
  if (headerIdx < 0) return { error: "거래일시와 금액 칸을 찾지 못했습니다. 은행에서 받은 거래내역 파일인지 확인해 주십시오.", items: [] };
  const header = rows[headerIdx].map(tight);
  const col = {};
  for (const [key, re] of Object.entries(H)) {
    const i = header.findIndex((h, j) => re.test(h) && !Object.values(col).includes(j));
    if (i >= 0) col[key] = i;
  }
  // 적요: 은행마다 뜻이 다름. 카카오뱅크 등은 '체크카드·이체' 같은 거래 종류, 하나은행은 거래 상대 이름.
  // 적요 칸 값이 대부분 거래 종류 말이 아니면 거래 상대로 보고, 원래 거래 상대 칸은 메모로 돌림
  const memoIdx = header.findIndex((h) => h === "적요");
  if (memoIdx >= 0) {
    const vals = rows.slice(headerIdx + 1).map((r) => clean(r[memoIdx])).filter(Boolean);
    const typeLike = vals.filter((v) => TYPE_WORD.test(v)).length;
    if (vals.length && typeLike / vals.length < 0.5) {
      if (col.txType === memoIdx) delete col.txType;
      if (col.place !== undefined && col.place !== memoIdx && col.memo === undefined) col.memo = col.place;
      col.place = memoIdx;
    } else if (col.place === undefined && col.txType === undefined) col.txType = memoIdx;
  }
  const items = [];
  for (const r of rows.slice(headerIdx + 1)) {
    const at = parseKstDateTime(col.time !== undefined ? `${clean(r[col.date])} ${clean(r[col.time])}` : clean(r[col.date]));
    if (!at) continue;
    let amount = null;
    if (col.amount !== undefined) {
      amount = parseAmount(r[col.amount]);
      // 입출금 구분: 구분 칸이 있으면 그 칸, 없으면(또는 칸이 어긋나 비었으면) 줄 안에 "입금"·"출금"만 적힌 칸
      const dir = clean(r[col.dir]) || r.map(clean).find((c) => DIR_ONLY.test(c)) || "";
      if (amount !== null && OUT_WORD.test(dir) && amount > 0) amount = -amount;
      if (amount !== null && IN_WORD.test(dir) && amount < 0) amount = -amount;
    } else {
      const o = parseAmount(r[col.out]) ?? 0, i = parseAmount(r[col.in]) ?? 0;
      amount = i - Math.abs(o);
    }
    if (!amount) continue;
    items.push({
      occurred_at: at, amount,
      balance_after: col.balance !== undefined ? parseAmount(r[col.balance]) : null,
      tx_type: clean(r[col.txType]), place: clean(r[col.place]), memo: clean(r[col.memo]),
    });
  }
  return { error: items.length ? null : "읽을 거래가 없습니다.", items };
}

/** 캡처에서 읽은 줄({date "YYYY-MM-DD", time "HH:MM", amount, counterparty, balance_after, tx_type}) → 거래 목록.
 * 캡처를 나눠 읽을 때 겹친 부분의 같은 줄은 하나만 남김 */
export function fromScreenshotRows(rows) {
  const seen = new Set(), items = [];
  for (const r of rows ?? []) {
    const at = parseKstDateTime(`${clean(r.date)} ${clean(r.time)}`);
    const amount = parseAmount(r.amount);
    if (!at || !amount) continue;
    const it = { occurred_at: at, amount, balance_after: r.balance_after == null ? null : parseAmount(r.balance_after), tx_type: clean(r.tx_type), place: clean(r.counterparty), memo: "" };
    const k = `${it.occurred_at}|${it.amount}|${it.balance_after ?? ""}|${it.place}`;
    if (seen.has(k)) continue;
    seen.add(k); items.push(it);
  }
  return items;
}

/* ---------- 캡처 글자 붙여넣기 (아이폰 텍스트 인식으로 복사한 글자) ---------- */
// 하나원큐: "2026.10.26 (월)" 날짜 줄 아래로 [시각(초) · 이름 · 거래구분 · ±금액 · 잔액 · (메모)]
// NH: [2026.10.16 15:11 · 이름 · 금액 · 잔액]. 들어온 돈은 + 없이 숫자만이라, −가 붙은 것만 나간 돈
const P_DATETIME = /(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})\.?\s+(\d{1,2}:\d{2}(?::\d{2})?)/;
const P_DATE = /(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})\.?(?:\s*\(?[월화수목금토일]\)?)?/;
const P_TIME = /(?<![\d:])(\d{1,2}:\d{2}(?::\d{2})?)(?![\d:])/;
const P_AMOUNT = /([+\-−–]?)\s?(\d{1,3}(?:,\d{3})+|\d+)\s?원/;
const TX_TYPES = /^(체크카드|신용카드|대체|이체|타행이체|타행입금|당행이체|입금|출금|ATM|자동이체|급여|이자|오픈뱅킹|인터넷|모바일|스마트폰|펌뱅킹|CMS|카드|현금|결제|환불)$/i;
// 화면 위쪽 메뉴 같은 글자 (거래 줄이 아님)
const NOISE = /^(거래내역조회|입출금\s*거래내역\s*조회|거래내역|전체|최신순|과거순|잔액|입금|출금|\d+개월|오늘|어제|조회|지금입장|LTE|5G|더보기)$/;
const pad2 = (n) => String(n).padStart(2, "0");

/** 복사한 글자 → 거래 줄 [{date "YYYY-MM-DD"|"", time, amount, place, balance_after, tx_type, memo}] */
export function parsePastedHistory(text) {
  const rows = [];
  let date = "", cur = null;
  const close = () => {
    if (cur?.amount) {
      // "출금"·"입금"이 따로 적혀 있으면 부호보다 그 말을 따름
      if (cur.dir) cur.amount = cur.dir * Math.abs(cur.amount);
      delete cur.dir;
      rows.push(cur);
    }
    cur = null;
  };
  const start = (d, t) => { close(); cur = { date: d, time: t.length === 4 ? `0${t}` : t, amount: 0, place: "", balance_after: null, tx_type: "", memo: "" }; };
  for (let line of String(text ?? "").split(/\r?\n/)) {
    line = clean(line);
    if (!line || /~/.test(line)) continue; // 조회 기간 줄
    // 한 줄에 여러 조각이 붙어 있을 수 있어 앞에서부터 차례로 떼어 냄
    while (line) {
      const cand = [
        ["dt", P_DATETIME.exec(line)], ["d", P_DATE.exec(line)], ["t", P_TIME.exec(line)], ["a", P_AMOUNT.exec(line)],
      ].filter(([, m]) => m).sort((x, y) => x[1].index - y[1].index || (x[0] === "dt" ? -1 : 1));
      const [kind, m] = cand[0] ?? [];
      let textPart = clean(m ? line.slice(0, m.index) : line);
      // "입금 김도현"처럼 앞에 붙은 입출금 말은 떼어 냄
      const lead = cur && textPart.match(/^(입금|출금|지급)\s+(.+)$/);
      if (lead) { cur.dir = OUT_WORD.test(lead[1]) ? -1 : 1; textPart = lead[2]; }
      if (textPart) {
        if (cur && DIR_ONLY.test(textPart)) cur.dir = OUT_WORD.test(textPart) ? -1 : 1;
        else if (cur && !NOISE.test(textPart)) {
          if (TX_TYPES.test(textPart) && !cur.tx_type) cur.tx_type = textPart;
          else if (/^\(.*\)$/.test(textPart) || cur.place) cur.memo = clean(`${cur.memo} ${textPart.replace(/^\((.*)\)$/, "$1")}`);
          else cur.place = textPart;
        }
      }
      if (!m) break;
      line = clean(line.slice(m.index + m[0].length));
      if (kind === "dt") { date = `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`; start(date, m[4]); }
      else if (kind === "d") { close(); date = `${m[1]}-${pad2(m[2])}-${pad2(m[3])}`; }
      else if (kind === "t") start(date, m[1]);
      else if (kind === "a" && cur) {
        const n = Number(m[2].replace(/,/g, ""));
        if (!cur.amount) cur.amount = m[1] && m[1] !== "+" ? -n : n;
        else if (cur.balance_after === null) cur.balance_after = n;
      }
    }
  }
  close();
  // 여러 캡처를 이어 붙여 겹친 줄은 하나만
  const seen = new Set();
  return rows.filter((r) => { const k = `${r.date}|${r.time}|${r.amount}|${r.balance_after}|${r.place}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

/* ---------- PDF 거래내역서 ---------- */
// PDF에는 표가 없고 글자 조각과 위치만 있음. 줄(lines: [{page, y, h, cells: [{x0, x1, text}]}], 위→아래)을 받아
// 제목 줄의 칸 위치에 맞춰 칸을 나눔. 날짜 칸이 비어 있는 줄(두 줄로 쓴 시각·내용)은 바로 위 거래에 이어 붙임
export function alignPdfRows(lines) {
  const t = (x) => clean(x).replace(/\s+/g, "");
  const isHead = (l) => l.cells.some((c) => H.date.test(t(c.text))) && l.cells.some((c) => H.amount.test(t(c.text)) || H.out.test(t(c.text)));
  const hi = lines.findIndex(isHead);
  if (hi < 0) return null;
  const names = lines[hi].cells.slice().sort((a, b) => a.x0 - b.x0).map((c) => clean(c.text));
  let centers;
  const useHead = (l) => {
    // 쪽마다 칸 위치가 조금씩 달라도 맞도록, 제목 줄을 만날 때마다 이름별로 칸 위치를 다시 잡음
    const next = names.map(() => null);
    for (const c of l.cells) { const i = names.indexOf(clean(c.text)); if (i >= 0) next[i] = (c.x0 + c.x1) / 2; }
    centers = next.map((x, i) => x ?? centers?.[i] ?? 0);
  };
  useHead(lines[hi]);
  const colOf = (c) => {
    const m = (c.x0 + c.x1) / 2;
    let best = 0;
    for (let i = 1; i < centers.length; i++) if (Math.abs(centers[i] - m) < Math.abs(centers[best] - m)) best = i;
    return best;
  };
  const dateCol = names.findIndex((n) => H.date.test(t(n)));
  const numCols = new Set(names.map((n, i) => (H.amount.test(t(n)) || H.out.test(t(n)) || H.in.test(t(n)) || H.balance.test(t(n)) ? i : -1)).filter((i) => i >= 0));
  const rows = [names];
  let prev = null; // 마지막 거래 줄 {cells, line}
  for (const l of lines.slice(hi + 1)) {
    if (isHead(l)) { useHead(l); prev = null; continue; } // 다음 쪽의 제목 줄
    const cells = names.map(() => "");
    for (const c of l.cells.slice().sort((a, b) => a.x0 - b.x0)) {
      const i = colOf(c);
      // 금액과 옆 칸 글자가 한 조각으로 붙어 나온 경우 ("7,100 (주)가게"): 금액은 금액 칸, 글자는 오른쪽 칸으로
      const m = clean(c.text).match(/^(-?\d{1,3}(?:,\d{3})+|-?\d+)\s+(\D.*)$/);
      const [a, b] = numCols.has(i) ? [i, i + 1] : [i - 1, i];
      if (m && numCols.has(a) && !numCols.has(b) && b < names.length && !cells[a]) { cells[a] = m[1]; cells[b] = clean(`${cells[b]} ${m[2]}`); continue; }
      cells[i] = clean(`${cells[i]} ${c.text}`);
    }
    if (parseKstDateTime(cells[dateCol])) { prev = { cells, line: l }; rows.push(cells); continue; }
    // 이어지는 줄(칸 안에서 위아래로 나뉜 글자): 같은 쪽, 바로 아래일 때만. 금액 칸은 비어 있을 때만 채움
    if (prev && prev.line.page === l.page && Math.abs(l.y - prev.line.y) < 2.6 * (l.h || 10)) {
      cells.forEach((t, i) => {
        if (!t) return;
        if (!numCols.has(i)) prev.cells[i] = clean(`${prev.cells[i]} ${t}`);
        else if (!prev.cells[i]) prev.cells[i] = t;
      });
      prev.line = l;
    } else prev = null;
  }
  return rows;
}

/** 같은 계좌의 같은 거래인지 알아보는 열쇠 */
export const importKey = (accountId, t) => `${accountId}|${t.occurred_at}|${t.amount}|${t.balance_after ?? ""}`;

/* ---------- 분류 ---------- */
export const normalizePlace = (s) => clean(s).toLowerCase().replace(/[\s()（）\-_.·]/g, "");

/** 가져온 거래에 종류와 분류를 붙임: 내 규칙 → 거래구분 단서 → 기본 */
/** 종류마다 정해진 부호. 지출은 나가고 수입은 들어온다.
 *  이체·저축·취소는 양쪽 다 될 수 있어 여기 없다 */
const KIND_SIGN = { expense: -1, income: 1 };

/** 내 규칙이 이 거래에 쓸 수 있는가. 부호가 어긋나면 쓰지 않는다.
 *
 * '엄마' 에게서 용돈을 받아 수입 규칙이 생긴 뒤 내가 엄마에게 돈을 보내면,
 * 곳 이름만 보던 예전 규칙은 그 -50,000원까지 수입으로 만들었다.
 * 은행 파일을 불러올 때마다 수입 합계가 부풀던 까닭이다. */
export const ruleFits = (rule, amount) => {
  const want = KIND_SIGN[rule.kind];
  return !want || Math.sign(amount) === want;
};

/** 카카오뱅크 '세이프박스' 같은, 같은 은행 안의 저금통.
 *  통장 안에서 자리만 옮긴 돈이라 지출도 수입도 아니다. 넣은 쪽(−)과 꺼낸 쪽(+)이
 *  둘 다 같은 통장에 찍히므로, 적금 계좌로 보낸 돈과는 셈하는 법이 다르다. */
export const SAFEBOX = /세이프\s*박스|safebox|저금통/i;

/** 세이프박스 이자. 이자는 입출금통장으로 들어오면서 줄에 '세이프박스' 가 같이 적히는데,
 *  이건 세이프박스에서 꺼낸 돈이 아니라 새로 생긴 수입이다.
 *  꺼낸 돈으로 보면 모인 돈이 이자만큼 적게 나온다. */
export const INTEREST = /이자/;

const txText = (t) => `${t.tx_type ?? ""} ${t.place ?? ""} ${t.memo ?? ""}`;

/** 이 거래가 세이프박스 이자인가 */
export const isSafeboxInterest = (t) => SAFEBOX.test(txText(t)) && INTEREST.test(txText(t));

/** 이 거래가 세이프박스로 오간 돈인가. 적요·내용·메모를 모두 본다
 *  (은행마다 '세이프박스' 가 적히는 칸이 다르다). 이자는 오간 돈이 아니므로 뺀다 */
export const isSafebox = (t) => SAFEBOX.test(txText(t)) && !INTEREST.test(txText(t));

export function classify(t, rules, categories) {
  const byName = (name) => categories.find((c) => c.name === name)?.id ?? null;
  // 세이프박스는 내 규칙보다 먼저 가른다. 한 번 지출로 잡혀 규칙이 생겨 버렸더라도
  // 통장 안에서 옮긴 돈을 다시 지출로 셈하면 안 되기 때문이다.
  if (isSafeboxInterest(t)) return { kind: "income", category_id: byName("기타 수입") };
  if (isSafebox(t)) return { kind: "saving", category_id: byName("저축") };
  const rule = t.place && rules.find((r) => r.place === normalizePlace(t.place));
  if (rule && ruleFits(rule, t.amount)) return { kind: rule.kind, category_id: rule.category_id };
  if (/적금|예금|저축/.test(`${t.tx_type} ${t.place}`)) return { kind: "saving", category_id: byName("저축") };
  if (t.amount > 0) return { kind: "income", category_id: /용돈/.test(t.place) ? byName("용돈") : /급여|월급/.test(`${t.tx_type} ${t.place}`) ? byName("급여") : null };
  return { kind: "expense", category_id: null };
}

/** 합계를 낼 때 쓰는 종류. 세이프박스 줄은 저장된 종류가 무엇이든 늘 이렇게 본다.
 *  예전에 지출로 들어간 내역을 고쳐 쓰지 않고도 합계가 맞게 하기 위해서다.
 *  (저장된 값을 한꺼번에 바꾸면 되돌리기 어렵고, 손으로 정한 분류까지 덮어쓴다) */
export const effectiveKind = (t) =>
  isSafeboxInterest(t) ? "income" : isSafebox(t) ? "saving" : t.kind;

/* ---------- 취소·이체·겹침 ---------- */
/** 예정 내역(아직 실제로 오가지 않은 돈)은 합계·잔액·짝 찾기에서 뺌 */
// 합계·잔액에 들어가는 내역. 예정 내역과 전월 이월금 줄은 뺀다
export const isReal = (t) => !t.planned && t.kind !== "carry";
const within = (a, b, ms) => Math.abs(Date.parse(a) - Date.parse(b)) <= ms;

/** 결제 뒤 같은 금액이 '취소·환불·체크카드(기타)'로 들어오면 둘 다 취소로 표시할 짝 [[결제, 취소]] */
export function findCancelPairs(txs) {
  const used = new Set(), pairs = [];
  txs = txs.filter(isReal);
  const refunds = txs.filter((t) => t.amount > 0 && /취소|환불|체크카드\s*\(기타\)|승인취소/.test(t.tx_type ?? ""));
  for (const r of refunds) {
    const pay = txs.filter((t) => t.amount === -r.amount && !used.has(t) && t.account_id === r.account_id
      && Date.parse(t.occurred_at) <= Date.parse(r.occurred_at) && within(t.occurred_at, r.occurred_at, 7 * 86400000))
      .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at))[0];
    if (pay) { used.add(pay); used.add(r); pairs.push([pay, r]); }
  }
  return pairs;
}

/** 내 계좌끼리 오간 돈: 다른 계좌에서 같은 금액이 10분 안에 나가고 들어온 짝 [[출금, 입금]] */
export function findTransferPairs(txs) {
  const used = new Set(), pairs = [];
  txs = txs.filter(isReal);
  const outs = txs.filter((t) => t.amount < 0 && t.kind !== "cancel").sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at));
  for (const o of outs) {
    const i = txs.find((t) => t.amount === -o.amount && t.account_id !== o.account_id && t.kind !== "cancel" && !used.has(t) && !used.has(o) && within(t.occurred_at, o.occurred_at, 10 * 60000));
    if (i) { used.add(o); used.add(i); pairs.push([o, i]); }
  }
  return pairs;
}

/* ---------- PAY 급여 ---------- */
const nearPay = (a, b) => a > 0 && b > 0 && Math.abs(a - b) <= a * 0.03;
/** PAY(../pay)의 한 달 요약에서 다음 달에 받을 돈. 일당은 일한 달에 바로 받으므로 뺌 */
export const payNet = (summary) => Math.round(summary.byPlace.filter((x) => x.place.pay_kind !== "daily").reduce((s, x) => s + x.net, 0));
/** month 에 받을 전월 급여(net)를 예정 한 줄로 맞추려면 할 일: { insert } | { update, id } | { remove } | null
 *  recent = 그달과 지난달의 급여 내역. 이미 들어온(확정된) 급여는 건드리지 않음 */
export function payPlan({ month, net, recent, categoryId, accountId }) {
  const from = shiftMonth(month, -1), memo = `PAY ${Number(from.slice(5))}월 급여`;
  const row = recent.find((t) => t.pay_month === from);
  if (row) {
    if (!row.planned || row.amount === net) return null;
    return net > 0 ? { id: row.id, update: { amount: net } } : { remove: row.id };
  }
  if (!(net > 0)) return null;
  const mine = recent.filter((t) => t.kind === "income" && !t.pay_month && !t.pair_id && !t.recurring_id && kstMonth(t.occurred_at) === month)
    .sort((a, b) => Math.abs(a.amount - net) - Math.abs(b.amount - net));
  const got = mine.find((t) => !t.planned && nearPay(net, t.amount));
  if (got) return { id: got.id, update: { pay_month: from } };
  // 손으로 적어 둔 급여 예정이 있으면 새로 만들지 않고 그 줄의 금액을 맞춤
  const noted = mine.find((t) => t.planned && t.source === "manual");
  if (noted) return { id: noted.id, update: { amount: net, pay_month: from, ...(noted.memo ? {} : { memo }) } };
  // 날짜와 계좌는 지난달 급여를 따름 (없으면 10일)
  const last = recent.filter((t) => t.kind === "income" && !t.planned && kstMonth(t.occurred_at) === from).sort((a, b) => b.amount - a.amount)[0];
  return { insert: {
    account_id: last?.account_id ?? accountId, occurred_at: `${recurringDay({ day: last ? Number(kstDay(last.occurred_at).slice(8)) : 10 }, month)}T00:00:00.000Z`,
    amount: net, kind: "income", category_id: categoryId, place: "", memo, planned: true, pay_month: from,
  } };
}

/** 미리 손으로 넣은 거래 중 파일의 거래와 같은 것 (같은 계좌·같은 금액·이틀 안, 가장 가까운 것) */
export function findManualMatch(t, manuals, taken = new Set()) {
  // PAY 급여 예정은 계산값이라 실제 입금과 조금 다를 수 있음 → 금액 3%·날짜 10일까지 같은 급여로 봄
  const same = (m) => (m.amount === t.amount && within(m.occurred_at, t.occurred_at, 2 * 86400000))
    || (m.pay_month && nearPay(m.amount, t.amount) && within(m.occurred_at, t.occurred_at, 10 * 86400000));
  return manuals.filter((m) => !taken.has(m.id) && m.account_id === t.account_id && same(m))
    .sort((a, b) => Math.abs(Date.parse(a.occurred_at) - Date.parse(t.occurred_at)) - Math.abs(Date.parse(b.occurred_at) - Date.parse(t.occurred_at)))[0] ?? null;
}

/* ---------- 합계와 예산 ---------- */
/** 수입에 더해 보여 주는 이월금 (분류처럼 다룸) */
export const CARRY_CAT = { id: "carry", kind: "income", name: "전월 이월금", color: "#868e96" };
/** 적금·예금·보증금처럼 당장 쓸 돈이 아닌 계좌 (하루얼마 plan/js/tdl.js 와 같은 잣대) */
export const isLocked = (a) => !!(a.saving_plan || a.saving_match || /적금|예금|저축|보증금|청약/.test(a.name ?? ""));
/** 그달 수입에 이월금을 넣어 셈하도록, 쓸 수 있는 계좌의 이월 줄을 수입으로 바꿔 돌려줌.
 *  화면의 월 합계에만 쓴다. 계좌 잔액에 쓰면 두 번 세진다 */
export function withCarry(txs, accounts) {
  const open = new Set(accounts.filter((a) => !isLocked(a)).map((a) => a.id));
  return txs.map((t) => (t.kind === "carry" && open.has(t.account_id) ? { ...t, kind: "income", category_id: CARRY_CAT.id } : t));
}
/** 한 달 요약: 수입·지출(이체·저축·취소 빼고), 저축, 분류별 지출 */
export function monthSummary(txs) {
  let income = 0, expense = 0, saving = 0;
  const byCat = {};
  for (const t of txs) {
    if (t.planned) continue;
    const kind = effectiveKind(t);
    if (kind === "income") income += t.amount;
    else if (kind === "expense") { expense += -t.amount; const k = t.category_id ?? "none"; byCat[k] = (byCat[k] ?? 0) + -t.amount; }
    // 적금 계좌로 들어온 쪽(+)은 짝으로 또 적히므로 빼고 셈한다.
    // 세이프박스는 같은 통장 안에서 오가니, 도로 꺼낸 돈(+)은 모은 돈에서 뺀다.
    else if (kind === "saving" && t.amount < 0) saving += -t.amount;
    else if (kind === "saving" && isSafebox(t)) saving -= t.amount;
  }
  return { income, expense, net: income - expense, saving, byCat };
}

/** 예산 상태: ok(80% 미만) / warn(80% 이상) / over(넘음) */
export function budgetStatus(spent, budget) {
  if (!budget) return { ratio: 0, state: "none" };
  const ratio = spent / budget;
  return { ratio, state: ratio > 1 ? "over" : ratio >= 0.8 ? "warn" : "ok" };
}

/** 그 달에 쓸 예산 한 줄을 고른다.
 *
 * 예산에는 '기본'(month 가 비어 있음)과 '그 달만'(month = "2026-11") 두 가지가 있다.
 * 그 달 것이 있으면 그것을, 없으면 기본을 쓴다. 기본만 쓰던 때와 똑같이 돌아간다.
 */
export function budgetFor(budgets, categoryId, month) {
  const id = categoryId ?? null;
  const mine = (budgets ?? []).filter((b) => (b.category_id ?? null) === id);
  return mine.find((b) => b.month === month) ?? mine.find((b) => !b.month) ?? null;
}

/** 그 달 예산 금액만. 없으면 undefined (budgetStatus 가 '예산 없음'으로 봄) */
export const budgetAmount = (budgets, categoryId, month) =>
  budgetFor(budgets, categoryId, month)?.amount;

/* ---------- 거래내역에서 부채 찾기 ---------- */

/** 부채로 보이는 거래의 단서. 은행 파일의 '거래구분'과 '내용'에 흔히 찍히는 말 */
export const DEBT_WORDS =
  /대출|상환|융자|차입|원리금|할부금|학자금|전세자금|주택자금|마이너스통장|카드론|캐피탈|저축은행|약관대출|신용대출|햇살론|버팀목|디딤돌|장학재단|리스료|loan/i;
/** 이자만 따로 나가는 거래 */
export const INTEREST_WORDS = /이자/;

/** 부채 한 건에 딸린 상환 내역. 손으로 적은 것 + 거래내역에서 자동으로 붙은 것.
 *
 * debt.match 에 곳 이름을 적어 두면 그 곳으로 '나간' 거래가 모두 이 부채의 상환이
 * 된다. 손으로 적으면서 거래를 이어 둔 것(tx_id)은 두 번 세지 않는다.
 */
/** 부채를 붙일 때 들여다보는 글자. 곳 이름만 보면, 은행 파일이 이름을 '거래구분'
 * 쪽에 적어 두거나 내가 메모에 적어 둔 경우를 놓친다. 후보를 찾을 때(debtCandidates)
 * 이미 거래구분까지 보고 있어서, 붙일 때만 곳만 보면 앞뒤가 안 맞는다 */
export const debtText = (t) => normalizePlace(`${t.place ?? ""} ${t.tx_type ?? ""} ${t.memo ?? ""}`);

/** 이 부채에 걸리는 거래인가. 들어온 돈·나간 돈 모두 같은 규칙으로 본다 */
function debtHits(debt, txs, sign) {
  const out = new Set(debt.tx_out ?? []);
  const inn = new Set(debt.tx_in ?? []);
  const key = debt.match ? normalizePlace(debt.match) : null;
  return (txs ?? []).filter((t) => isReal(t) && Math.sign(t.amount) === sign && !out.has(t.id)
    && (inn.has(t.id) || (key && debtText(t).includes(key))));
}

/** 이 부채로 '들어온' 돈. 대출을 받은 거래가 여기 잡힌다.
 * 은행 파일에서는 이런 거래가 수입으로 분류되기 쉬운데, 빌린 돈은 수입이 아니다 */
/** 실제로 빌린 금액.
 *
 * 빚으로 들어온 돈은 거래내역에 + 로 찍힌다. 그 합계가 곧 빌린 금액이라,
 * 잡힌 + 가 하나라도 있으면 그것을 쓴다 — 마이너스통장처럼 더 빌리면 남은 빚도
 * 저절로 늘어난다. 하나도 없을 때만 등록할 때 손으로 적은 원금을 쓴다.
 * (가져오지 않은 옛 거래가 있으면 빌린 금액이 실제보다 적게 잡힐 수 있다.
 *  그럴 때는 그 입금 거래를 '찾아 넣기' 로 담으면 된다.) */
export function debtBorrowed(debt, txs) {
  const got = debtBorrowings(debt, txs);
  return got.length ? got.reduce((s, g) => s + g.amount, 0) : Number(debt.principal);
}

export function debtBorrowings(debt, txs) {
  return debtHits(debt, txs, 1)
    .map((t) => ({ tx_id: t.id, on: kstDay(t.occurred_at), amount: t.amount,
                   place: t.place ?? "", kind: t.kind ?? "" }))
    .sort((a, b) => a.on.localeCompare(b.on));
}

export function debtPayments(debt, manual, txs) {
  const mine = (manual ?? []).filter((p) => p.debt_id === debt.id);
  const out = new Set(debt.tx_out ?? []);   // 곳은 맞지만 내가 뺀 거래
  const inn = new Set(debt.tx_in ?? []);    // 곳은 안 맞지만 내가 넣은 거래
  if (!debt.match && !inn.size) return mine.slice().sort((a, b) => a.paid_on.localeCompare(b.paid_on));
  const key = debt.match ? normalizePlace(debt.match) : null;
  const linked = new Set(mine.map((p) => p.tx_id).filter(Boolean));
  const auto = (txs ?? [])
    .filter((t) => isReal(t) && t.amount < 0 && !linked.has(t.id) && !out.has(t.id)
      && (inn.has(t.id) || (key && debtText(t).includes(key))))
    .map((t) => ({
      id: "tx:" + t.id, debt_id: debt.id, tx_id: t.id,
      paid_on: kstDay(t.occurred_at), amount: -t.amount,
      // 은행 파일은 원금과 이자를 나눠 주지 않는다. '이자'라고 찍힌 거래만 이자로 본다
      interest: INTEREST_WORDS.test((t.tx_type ?? "") + " " + (t.place ?? "")) ? -t.amount : 0,
      memo: t.place ?? "", auto: true, picked: inn.has(t.id),
    }));
  return [...mine, ...auto].sort((a, b) => a.paid_on.localeCompare(b.paid_on));
}

/** 곳은 맞지만 내가 빼 둔 거래. 부채 화면에서 '다시 넣기'로 보여 주려고 쓴다 */
export function debtExcluded(debt, txs) {
  const out = new Set(debt.tx_out ?? []);
  if (!out.size) return [];
  return (txs ?? []).filter((t) => out.has(t.id)).sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));
}

/** 거래내역에서 '이거 부채 아닌가' 싶은 곳을 찾아 제안한다.
 *
 * 이미 등록한 부채가 잡아가는 곳은 뺀다. 같은 곳끼리 묶어, 나간 돈이 여러 번
 * 되풀이되는 것부터 보여 준다 (한 번 스친 거래는 부채가 아닐 때가 많다).
 */
export function debtCandidates(txs, debts = [], minCount = 2) {
  const taken = (debts ?? []).filter((d) => d.match).map((d) => normalizePlace(d.match));
  const groups = new Map();
  for (const t of txs ?? []) {
    if (!isReal(t) || !t.place) continue;
    if (!DEBT_WORDS.test(`${t.tx_type ?? ""} ${t.place} ${t.memo ?? ""}`)) continue;
    const key = normalizePlace(t.place);
    if (!key || taken.some((x) => x && key.includes(x))) continue;
    if (!groups.has(key)) groups.set(key, { key, place: t.place.trim(), out: 0, in: 0, txs: [] });
    const g = groups.get(key);
    g.txs.push(t);
    if (t.amount < 0) g.out += -t.amount; else g.in += t.amount;
  }
  return [...groups.values()]
    .map((g) => {
      const days = g.txs.map((t) => kstDay(t.occurred_at)).sort();
      const outs = g.txs.filter((t) => t.amount < 0);
      const months = new Set(outs.map((t) => kstMonth(t.occurred_at))).size;
      return {
        key: g.key, place: g.place, out: g.out, in: g.in, txs: g.txs,
        count: g.txs.length, payCount: outs.length,
        first: days[0], last: days[days.length - 1],
        borrowed: g.in || null,                      // 들어온 돈이 있으면 빌린 돈일 수 있다
        monthly: months ? Math.round(g.out / months) : 0,
      };
    })
    .filter((g) => g.payCount >= minCount || g.borrowed)
    .sort((a, b) => b.out - a.out);
}

/** 아직 갚아야 할 빚을 모두 더한다. 다 갚음으로 표시한 것은 뺀다. */
export function debtTotal(debts, payments, today, txs = []) {
  const open = (debts ?? []).filter((d) => !d.closed);
  const each = open.map((d) => ({ debt: d, st: debtStatus(d, debtPayments(d, payments, txs), today, txs) }));
  const remaining = each.reduce((s, x) => s + x.st.remaining, 0);
  const thisMonth = each.reduce((s, x) => s + x.st.thisMonth, 0);
  // 가장 가까운 갚는 날 (적어 둔 것만)
  const dues = open.map((d) => d.due_on).filter(Boolean).sort();
  return {
    count: open.length, remaining, thisMonth,
    principal: each.reduce((s, x) => s + x.st.borrowed, 0),
    nextDue: dues[0] ?? null,
    each: each.sort((a, b) => b.st.remaining - a.st.remaining),
  };
}

/** 지난달 대비 변화율 (%) — 지난달이 0이면 null */
export const changeRate = (now, before) => (before ? Math.round(((now - before) / before) * 100) : null);
/** 수입 대비 지출 비율(%). 수입이 없으면 null (0으로 나눌 수 없음) */
export const spendRate = (expense, income) => (income > 0 ? Math.round((expense / income) * 100) : null);

/** 계좌 잔액: 잔액이 적힌 가장 최근 거래 + 그 뒤 손으로 넣은 거래들. 잔액 기록이 없으면 시작 잔액 + 합계 */
export function accountBalance(account, txs, categories = []) {
  const mine = txs.filter((t) => t.account_id === account.id && isReal(t));
  const withBal = mine.filter((t) => t.balance_after != null);
  let own;
  if (!withBal.length) own = (account.opening_balance ?? 0) + mine.reduce((s, t) => s + t.amount, 0);
  else {
    // 은행 파일의 '거래 후 잔액'이 있는 가장 늦은 거래부터 이어서 셈.
    // 같은 시각(초가 없는 캡처·PDF 등)에 여러 건이면, 다른 거래의 '거래 전 잔액'이 되지 않는 쪽이 마지막
    const lastT = Math.max(...withBal.map((t) => Date.parse(t.occurred_at)));
    const group = withBal.filter((t) => Date.parse(t.occurred_at) === lastT);
    const end = group.find((x) => !group.some((y) => y !== x && y.balance_after - y.amount === x.balance_after)) ?? group.at(-1);
    own = end.balance_after + mine.filter((t) => Date.parse(t.occurred_at) > lastT || (Date.parse(t.occurred_at) === lastT && t.balance_after == null))
      .reduce((s, t) => s + t.amount, 0);
  }
  return own + savingDeposits(account, txs, categories).reduce((s, t) => s - t.amount, 0);
}

/** 적금·예금 계좌(saving_match가 있는 계좌)로 들어간 돈: 다른 통장에서 나간 저축·이체 내역 중 그 이름(어디서·거래구분·메모·분류 이름)이 들어간 것 (amount는 −).
 * 넣는 계좌를 골라 저장한 저축(짝이 있는 내역)은 이미 그 계좌에 들어가 있으므로 뺌 */
export function savingDeposits(account, txs, categories = []) {
  const key = normalizePlace(account.saving_match ?? "");
  if (!key) return [];
  const catName = (id) => categories.find((c) => c.id === id)?.name ?? "";
  return txs.filter((t) => isReal(t) && t.account_id !== account.id && t.amount < 0 && !t.pair_id && (t.kind === "saving" || t.kind === "transfer")
    && normalizePlace(`${t.place ?? ""}${t.tx_type ?? ""}${t.memo ?? ""}${catName(t.category_id)}`).includes(key));
}

/* ---------- 세이프박스 (통장 안의 저금통) ---------- */
/** 세이프박스로 오간 내역, 최근 것부터. 종류가 아니라 적힌 말로 고른다:
 *  예전에 지출로 잘못 들어간 내역도 여기서는 제대로 보여야 하기 때문이다 */
export const safeboxRows = (txs) =>
  txs.filter((t) => isReal(t) && isSafebox(t))
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at));

/** 세이프박스에 모여 있는 돈: 넣은 돈(−) − 꺼낸 돈(+) */
export const safeboxBalance = (txs) => safeboxRows(txs).reduce((s, t) => s - t.amount, 0);

/** 세이프박스 이자로 받은 내역, 최근 것부터 */
export const safeboxInterestRows = (txs) =>
  txs.filter((t) => isReal(t) && isSafeboxInterest(t))
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at));

/** 이자로 받은 돈 합계 */
export const safeboxInterestTotal = (txs) => safeboxInterestRows(txs).reduce((s, t) => s + t.amount, 0);

/** 종류가 잘못 들어가 있는 내역.
 *  toSaving: 세이프박스로 오간 돈인데 지출·수입에 섞인 것
 *  toIncome: 세이프박스 이자인데 수입이 아닌 것 */
export function safeboxFixes(txs) {
  return {
    toSaving: safeboxRows(txs).filter((t) => t.kind === "expense" || t.kind === "income"),
    toIncome: safeboxInterestRows(txs).filter((t) => t.kind !== "income"),
  };
}

/** 세이프박스인데 아직 저축으로 안 잡혀 지출·수입에 섞여 있는 내역 */
export const safeboxMiscounted = (txs) => safeboxFixes(txs).toSaving;

/** 통장별로 모은 돈 [{ account_id, amount, count, last }], 많은 쪽부터 */
export function safeboxByAccount(txs) {
  const by = new Map();
  for (const t of safeboxRows(txs)) {
    const v = by.get(t.account_id) ?? { account_id: t.account_id, amount: 0, count: 0, last: t.occurred_at };
    v.amount -= t.amount; v.count += 1;
    if (Date.parse(t.occurred_at) > Date.parse(v.last)) v.last = t.occurred_at;
    by.set(t.account_id, v);
  }
  return [...by.values()].sort((x, y) => y.amount - x.amount);
}

/* ---------- 적금 계산 (청년미래적금처럼 정부 기여금이 붙는 적금) ---------- */
// plan: { start: "YYYY-MM-DD" 가입일, months: 기간(개월), rate: 적금 금리(%), match: 기여금 비율(%) }
// 엑셀 계산기와 같은 방식: 이자는 단리(일수/365 × 금액 × 금리). 기여금 = 입금액 × 비율, 입금한 다음 달 15일에 적립
const dayNum = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86400000;
const ymd = (y, m, d) => { const t = new Date(Date.UTC(y, m, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`; };
const addMonths = (d, n) => ymd(+d.slice(0, 4), +d.slice(5, 7) - 1 + n, +d.slice(8, 10));

/** deposits: [{ date: "YYYY-MM-DD", amount }] 실제 입금. today: "YYYY-MM-DD" */
export function savingPlan(plan, deposits, today) {
  const months = Number(plan.months) || 36, rate = (Number(plan.rate) || 0) / 100, match = (Number(plan.match) || 0) / 100;
  const maturity = addMonths(plan.start, months);
  const actual = deposits.filter((d) => d.amount > 0 && !d.planned).map((d) => ({ ...d, planned: false })).sort((a, b) => a.date.localeCompare(b.date));
  // 앞으로 넣을 돈은 가정하지 않음. 예정 내역으로 직접 적어 둔 것만 예정 회차로 넣음
  const planned = deposits.filter((d) => d.amount > 0 && d.planned).map((d) => ({ ...d, planned: true, marked: true }));
  planned.sort((a, b) => a.date.localeCompare(b.date));
  const until = (from, to) => Math.max(0, dayNum(to) - dayNum(from)) / 365;
  const rows = [...actual, ...planned].map((d, i) => {
    const matchDate = ymd(+d.date.slice(0, 4), +d.date.slice(5, 7), 15);
    const matchAmt = d.amount * match;
    return {
      no: i + 1, ...d, matchDate, matchAmt,
      interest: until(d.date, maturity) * d.amount * rate,
      matchInterest: matchDate < maturity ? until(matchDate, maturity) * matchAmt * rate : 0,
    };
  });
  const sum = (list, f) => list.reduce((s, r) => s + f(r), 0);
  const paid = rows.filter((r) => !r.planned);
  const credited = paid.filter((r) => r.matchDate <= today);
  const now = {
    principal: sum(paid, (r) => r.amount),
    match: sum(credited, (r) => r.matchAmt),
    interest: sum(paid, (r) => until(r.date, today < maturity ? today : maturity) * r.amount * rate)
      + sum(credited, (r) => until(r.matchDate, today < maturity ? today : maturity) * r.matchAmt * rate),
  };
  now.total = now.principal + now.match + now.interest;
  const end = { principal: sum(rows, (r) => r.amount), match: sum(rows, (r) => r.matchAmt), interest: sum(rows, (r) => r.interest), matchInterest: sum(rows, (r) => r.matchInterest) };
  end.total = end.principal + end.match + end.interest + end.matchInterest;
  return { maturity, rows, now, end, paidCount: paid.length, months };
}

/** 날짜별 지출·수입 (꺾은선그래프용). 이번 달이면 오늘까지만. 예정 내역·이체·저축·취소는 뺌 */
export function dailyFlow(txs, month, today) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const end = today.startsWith(month) ? Number(today.slice(8, 10)) : last;
  const days = Array.from({ length: end }, (_, i) => ({ day: `${month}-${pad(i + 1)}`, out: 0, in: 0 }));
  for (const t of txs) {
    if (t.planned) continue;
    const d = days[Number(kstDay(t.occurred_at).slice(8, 10)) - 1];
    if (!d || !kstDay(t.occurred_at).startsWith(month)) continue;
    const kind = effectiveKind(t);
    if (kind === "expense") d.out -= t.amount;
    else if (kind === "income") d.in += t.amount;
  }
  return days;
}

/* ---------- 부채 ---------- */
/** 부채 하나의 상환 상태: 갚은 원금(상환액 − 이자), 낸 이자, 남은 원금, 진행률, 최근 3개월 평균으로 본 다 갚는 예상 달 */
export function debtStatus(debt, payments, today, txs = []) {
  const mine = payments.filter((p) => p.debt_id === debt.id).sort((a, b) => a.paid_on.localeCompare(b.paid_on));
  const paidPrincipal = mine.reduce((s, p) => s + p.amount - (p.interest ?? 0), 0);
  const paidInterest = mine.reduce((s, p) => s + (p.interest ?? 0), 0);
  // 빌린 금액은 거래내역의 + 합계. 잡힌 것이 없을 때만 손으로 적은 원금
  const borrowed = debtBorrowed(debt, txs);
  const fromTxs = debtBorrowings(debt, txs).length > 0;
  const remaining = Math.max(0, borrowed - paidPrincipal);
  // 최근 3개월(이번 달 빼고) 평균 원금 상환액으로 남은 개월 수 추정
  const months = [1, 2, 3].map((k) => shiftMonth(today.slice(0, 7), -k));
  const recent = mine.filter((p) => months.includes(p.paid_on.slice(0, 7))).reduce((s, p) => s + p.amount - (p.interest ?? 0), 0) / 3;
  const monthsLeft = remaining && recent > 0 ? Math.ceil(remaining / recent) : null;
  return {
    payments: mine, paidPrincipal, paidInterest, remaining,
    borrowed, fromTxs,
    ratio: borrowed > 0 ? Math.min(1, paidPrincipal / borrowed) : 0,
    last: mine.at(-1) ?? null,
    payoffMonth: monthsLeft !== null ? shiftMonth(today.slice(0, 7), monthsLeft) : null,
    thisMonth: mine.filter((p) => p.paid_on.startsWith(today.slice(0, 7))).reduce((s, p) => s + p.amount, 0),
  };
}

/** 자주 쓰는 내역 (빠른 입력 버튼): 최근 손으로 넣은 곳·분류 조합 중 많이 쓴 순 */
export function frequentEntries(txs, limit = 6) {
  const count = new Map();
  for (const t of txs) {
    if (!t.place || effectiveKind(t) !== "expense" || t.planned) continue;
    const k = `${t.place}|${t.category_id ?? ""}`;
    const c = count.get(k) ?? { place: t.place, category_id: t.category_id, amount: -t.amount, n: 0 };
    c.n++; count.set(k, c);
  }
  return [...count.values()].sort((a, b) => b.n - a.n).slice(0, limit);
}

/* ---------- 고정 수입·지출 (매월 반복) ---------- */
// rec: { kind, amount(양수), day(1~31), start_month "YYYY-MM", end_month "YYYY-MM" 또는 null }
const lastDay = (month) => { const [y, m] = month.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
/** 그 달에 들어가는 날 (31일로 정해도 30일까지인 달은 30일) */
export const recurringDay = (rec, month) => `${month}-${String(Math.min(rec.day, lastDay(month))).padStart(2, "0")}`;
/** 그 달에 해당하는 고정 항목인지 */
export const recurringActive = (rec, month) => month >= rec.start_month && (!rec.end_month || month <= rec.end_month);
/** 오늘(한국 날짜)까지 날짜가 지나 내역으로 만들어야 하는 달들 */
export function recurringDueMonths(rec, today) {
  const out = [];
  for (let m = rec.start_month; m <= today.slice(0, 7) && (!rec.end_month || m <= rec.end_month); m = shiftMonth(m, 1)) {
    if (recurringDay(rec, m) <= today) out.push(m);
  }
  return out;
}
/** 반복 항목 하나 → 그 달의 내역 (한국 시각 오전 9시) */
export function recurringTx(rec, month) {
  const sign = rec.kind === "income" ? 1 : -1;
  return {
    account_id: rec.account_id, occurred_at: new Date(Date.parse(`${recurringDay(rec, month)}T09:00:00+09:00`)).toISOString(),
    amount: sign * Math.abs(rec.amount), kind: rec.kind, category_id: rec.category_id, place: rec.name, memo: "고정",
    recurring_id: rec.id, recurring_month: month,
  };
}
/** 그 달의 고정 항목 합계 (예정 포함) */
export function recurringTotals(recs, month) {
  const t = { income: 0, expense: 0, saving: 0 };
  for (const r of recs) if (recurringActive(r, month)) t[r.kind] += Math.abs(r.amount);
  return t;
}

/* ---------- 수입·저축 목표 ---------- */
/** 목표는 많이 할수록 좋음: done(다 채움) / near(80% 이상) / ok */
export function goalStatus(got, goal) {
  if (!goal) return { ratio: 0, state: "none" };
  const ratio = got / goal;
  return { ratio, state: ratio >= 1 ? "done" : ratio >= 0.8 ? "near" : "ok" };
}
/** 한 달 분류별 수입·저축 합계 */
export function inflowByCat(txs) {
  const out = {};
  for (const t of txs) {
    if (t.planned) continue;
    const kind = effectiveKind(t);
    if (kind === "income") out[t.category_id ?? "none"] = (out[t.category_id ?? "none"] ?? 0) + t.amount;
    else if (kind === "saving" && t.amount < 0) out[t.category_id ?? "none"] = (out[t.category_id ?? "none"] ?? 0) - t.amount;
    // monthSummary 와 같은 잣대: 세이프박스에서 도로 꺼낸 돈은 모은 돈에서 뺀다
    else if (kind === "saving" && isSafebox(t)) out[t.category_id ?? "none"] = (out[t.category_id ?? "none"] ?? 0) - t.amount;
  }
  return out;
}
