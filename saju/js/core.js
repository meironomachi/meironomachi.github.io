// 사주팔자(四柱八字) 계산기 — 브라우저용.
// saju 스킬의 scripts/saju.py (1.1.0) 를 그대로 옮긴 것. 계산 결과가 파이썬과 한 글자도
// 다르지 않아야 해서, 자료 구조와 차례를 될 수 있으면 그대로 두었다.
//
//  - 절기 시각: 1899~2101년 표 (data/terms.json)
//  - 한국 표준시 역사(1908~1912·1954~1961 UTC+8:30)와 서머타임(1948~1960, 1987~1988) 자동 반영
//  - 한국 음력(1900~2049) 입력, 윤달 지원
//  - 시간 기준: 시계 시각 / 경도 보정 / 진태양시, 자시: 0시 / 23시

export const VERSION = "1.1.0";

// ------------------------------------------------------------------ 기본 표
export const GAN = "甲乙丙丁戊己庚辛壬癸";
export const GAN_KO = "갑을병정무기경신임계";
export const ZHI = "子丑寅卯辰巳午未申酉戌亥";
export const ZHI_KO = "자축인묘진사오미신유술해";
export const ZHI_ANIMAL_KO = ["쥐", "소", "호랑이", "토끼", "용", "뱀", "말", "양", "원숭이", "닭", "개", "돼지"];

export const WX = "木火土金水";
export const WX_KO = "목화토금수";
const GAN_WX = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
const ZHI_WX = [4, 2, 0, 0, 2, 1, 1, 2, 3, 3, 2, 4];
// 지장간(여기·중기·정기 순, 마지막이 정기)
const HIDDEN = {
  0: [8, 9], 1: [9, 7, 5], 2: [4, 2, 0], 3: [0, 1], 4: [1, 9, 4], 5: [4, 6, 2],
  6: [2, 5, 3], 7: [3, 1, 5], 8: [4, 8, 6], 9: [6, 7], 10: [7, 3, 4], 11: [4, 0, 8],
};

export const TEN_KO = ["비견", "겁재", "식신", "상관", "편재", "정재", "편관", "정관", "편인", "정인"];
export const STAGE_KO = ["장생", "목욕", "관대", "건록", "제왕", "쇠", "병", "사", "묘", "절", "태", "양"];
const STAGE_START = { 0: 11, 1: 6, 2: 2, 3: 9, 4: 2, 5: 9, 6: 5, 7: 0, 8: 8, 9: 3 };

export const TERM_NAMES_KO = ["소한", "대한", "입춘", "우수", "경칩", "춘분", "청명", "곡우", "입하", "소만", "망종", "하지",
  "소서", "대서", "입추", "처서", "백로", "추분", "한로", "상강", "입동", "소설", "대설", "동지"];
export const TERM_NAMES_HANJA = ["小寒", "大寒", "立春", "雨水", "驚蟄", "春分", "淸明", "穀雨", "立夏", "小滿", "芒種", "夏至",
  "小暑", "大暑", "立秋", "處暑", "白露", "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至"];
const JIE_INDEX = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];
const JIE_MONTH_ZHI = { 0: 1, 2: 2, 4: 3, 6: 4, 8: 5, 10: 6, 12: 7, 14: 8, 16: 9, 18: 10, 20: 11, 22: 0 };

export const PLACES = {
  "서울": 126.98, "인천": 126.71, "수원": 127.03, "성남": 127.13, "용인": 127.18, "고양": 126.83,
  "안산": 126.83, "안양": 126.93, "평택": 127.11, "안성": 127.28, "의정부": 127.04, "파주": 126.78,
  "김포": 126.72, "화성": 126.83, "부천": 126.78,
  "춘천": 127.73, "원주": 127.95, "강릉": 128.90, "속초": 128.59,
  "대전": 127.38, "세종": 127.29, "청주": 127.49, "천안": 127.15, "충주": 127.93,
  "전주": 127.15, "광주": 126.85, "목포": 126.39, "여수": 127.66, "순천": 127.49,
  "대구": 128.60, "포항": 129.37, "경주": 129.22, "안동": 128.73, "구미": 128.34,
  "부산": 129.08, "울산": 129.31, "창원": 128.68, "진주": 128.11, "김해": 128.88,
  "제주": 126.53, "서귀포": 126.56, "평양": 125.75,
  "도쿄": 139.69, "오사카": 135.50, "베이징": 116.40, "상하이": 121.47, "타이베이": 121.56,
  "홍콩": 114.17, "싱가포르": 103.82, "뉴욕": -74.01, "로스앤젤레스": -118.24, "시카고": -87.63,
  "토론토": -79.38, "밴쿠버": -123.12, "런던": -0.13, "파리": 2.35, "베를린": 13.40,
  "시드니": 151.21, "멜버른": 144.96, "오클랜드": 174.76, "호치민": 106.70, "방콕": 100.50, "마닐라": 120.98,
};

// 한국 표준시·서머타임이 바뀐 때(UTC), 그때부터의 UTC 차이(시간), 서머타임인지. tz database Asia/Seoul 과 같다.
const KOREA_TZ = [
  [Date.UTC(1800, 0, 1), 8 + 27 / 60 + 52 / 3600, false],
  [Date.UTC(1908, 2, 31, 15, 32, 8), 8.5, false],
  [Date.UTC(1911, 11, 31, 15, 30), 9.0, false],
  [Date.UTC(1948, 4, 31, 15, 0), 10.0, true], [Date.UTC(1948, 8, 12, 14, 0), 9.0, false],
  [Date.UTC(1949, 3, 2, 15, 0), 10.0, true], [Date.UTC(1949, 8, 10, 14, 0), 9.0, false],
  [Date.UTC(1950, 2, 31, 15, 0), 10.0, true], [Date.UTC(1950, 8, 9, 14, 0), 9.0, false],
  [Date.UTC(1951, 4, 5, 15, 0), 10.0, true], [Date.UTC(1951, 8, 8, 14, 0), 9.0, false],
  [Date.UTC(1954, 2, 20, 15, 0), 8.5, false],
  [Date.UTC(1955, 4, 4, 15, 30), 9.5, true], [Date.UTC(1955, 8, 8, 14, 30), 8.5, false],
  [Date.UTC(1956, 4, 19, 15, 30), 9.5, true], [Date.UTC(1956, 8, 29, 14, 30), 8.5, false],
  [Date.UTC(1957, 4, 4, 15, 30), 9.5, true], [Date.UTC(1957, 8, 21, 14, 30), 8.5, false],
  [Date.UTC(1958, 4, 3, 15, 30), 9.5, true], [Date.UTC(1958, 8, 20, 14, 30), 8.5, false],
  [Date.UTC(1959, 4, 2, 15, 30), 9.5, true], [Date.UTC(1959, 8, 19, 14, 30), 8.5, false],
  [Date.UTC(1960, 3, 30, 15, 30), 9.5, true], [Date.UTC(1960, 8, 17, 14, 30), 8.5, false],
  [Date.UTC(1961, 7, 9, 15, 30), 9.0, false],
  [Date.UTC(1987, 4, 9, 17, 0), 10.0, true], [Date.UTC(1987, 9, 10, 17, 0), 9.0, false],
  [Date.UTC(1988, 4, 7, 17, 0), 10.0, true], [Date.UTC(1988, 9, 8, 17, 0), 9.0, false],
];

export class SajuError extends Error {}

// ------------------------------------------------------------------ 시각 다루기 (모두 UTC 밀리초)
const HOUR = 3600000, DAY = 86400000, MIN = 60000;
const ORD_EPOCH = 719163;   // 1970-01-01 의 파이썬 date.toordinal()

export const ordinalOf = (ms) => Math.floor(ms / DAY) + ORD_EPOCH;
export const fromOrdinal = (o) => (o - ORD_EPOCH) * DAY;
const parts = (ms) => { const d = new Date(ms); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() }; };
const p2 = (n) => String(n).padStart(2, "0");
export const isoDate = (ms) => { const p = parts(ms); return `${p.y}-${p2(p.mo)}-${p2(p.d)}`; };
export const isoMin = (ms) => { const p = parts(ms); return `${p.y}-${p2(p.mo)}-${p2(p.d)} ${p2(p.h)}:${p2(p.mi)}`; };
export const hhmm = (ms) => { const p = parts(ms); return `${p2(p.h)}:${p2(p.mi)}`; };

// ------------------------------------------------------------------ 자료 (절기·음력)
let _TERMS = null, _LUNAR = null;

/** 절기표와 음력표를 불러온다. 쓰기 전에 한 번 await 해야 한다. */
export async function load(base = "./data/") {
  if (_TERMS && _LUNAR) return;
  const [t, l] = await Promise.all([
    fetch(base + "terms.json").then((r) => r.json()),
    fetch(base + "lunar_ko.json").then((r) => r.json()),
  ]);
  setData(t, l);
}

/** 이미 읽어 둔 자료를 그대로 넣는다 (시험·서버에서 씀). */
export function setData(termsRaw, lunarRaw) {
  _TERMS = new Map();
  for (const [y, v] of Object.entries(termsRaw)) {
    let acc = 0;
    const row = v.map((x, i) => { acc = i === 0 ? x : acc + x; return acc * 1000; });
    _TERMS.set(Number(y), row);
  }
  _LUNAR = new Map(Object.entries(lunarRaw).map(([k, v]) => [Number(k), v]));
}

export const ready = () => !!(_TERMS && _LUNAR);
const terms = () => { if (!_TERMS) throw new SajuError("절기표를 아직 불러오지 않았어요"); return _TERMS; };
const lunarTab = () => { if (!_LUNAR) throw new SajuError("음력표를 아직 불러오지 않았어요"); return _LUNAR; };

export function termTime(year, idx) {
  const t = terms();
  if (!t.has(year)) throw new SajuError(`절기 표는 1899~2101년만 있어요 (${year}년)`);
  return t.get(year)[idx];
}

// ------------------------------------------------------------------ 시간대
export function koreaOffsetAt(utc) {
  let off = KOREA_TZ[0][1], dst = false;
  for (const [t, o, d] of KOREA_TZ) {
    if (utc >= t) { off = o; dst = d; } else break;
  }
  return [off, dst];
}

/** UTC → 그때 한국 벽시계 시각 글자(분 단위 반올림). */
export function kstStr(utc) {
  const [off] = koreaOffsetAt(utc);
  return isoMin(utc + off * HOUR + 30000);
}

/** 한국 벽시계 시각(UTC처럼 담은 ms) → {utc, off, dst, note}. 없던 시각·두 번 지난 시각도 처리. */
function koreaLocalToUtc(local) {
  const cands = [], seen = new Set();
  for (const [, o] of KOREA_TZ) {
    const u = local - o * HOUR;
    const [o2, d2] = koreaOffsetAt(u);
    const key = `${u}|${o2}|${d2}`;
    if (Math.abs(o2 - o) < 1e-9 && !seen.has(key)) { seen.add(key); cands.push([u, o2, d2]); }
  }
  if (!cands.length) {
    for (let i = 1; i < KOREA_TZ.length; i++) {
      const [t, oNew, dNew] = KOREA_TZ[i];
      const oOld = KOREA_TZ[i - 1][1], dOld = KOREA_TZ[i - 1][2];
      const lo = t + oOld * HOUR, hi = t + oNew * HOUR;
      if (lo <= local && local < hi) {
        return { utc: local - oOld * HOUR, off: oOld, dst: dOld, note: ["gap", dNew, oNew - oOld] };
      }
    }
    throw new SajuError("시각을 시간대에 맞추지 못했어요");
  }
  let note = null;
  if (cands.length > 1) {
    cands.sort((a, b) => (a[2] === b[2] ? a[0] - b[0] : (a[2] ? 1 : -1)));
    note = ["ambiguous", cands.some((c) => c[2]), Math.abs(cands[0][1] - cands[1][1])];
  }
  const [u, o, d] = cands[0];
  return { utc: u, off: o, dst: d, note };
}

/** '+09:00', '-5', 'UTC+8' → 시간 단위 숫자. */
export function parseTz(s) {
  if (s === null || s === undefined || String(s).trim() === "") return null;
  const s0 = String(s).trim();
  const t = s0.toUpperCase().replace("UTC", "").replace("GMT", "").trim();
  let v;
  if (t.includes(":")) {
    const sign = t.startsWith("-") ? -1 : 1;
    const [h, m] = t.replace(/^[+-]/, "").split(":");
    v = sign * (Number(h) + Number(m) / 60);
  } else v = Number(t);
  if (!Number.isFinite(v)) throw new SajuError(`시간대를 모르겠어요: ${s0} (예: +09:00, -5)`);
  if (v < -14 || v > 14) throw new SajuError(`시간대가 범위(-14~+14)를 벗어났어요: ${s0}`);
  return v;
}

// ------------------------------------------------------------------ 균시차(진태양시)
export function equationOfTimeMinutes(utc) {
  const p = parts(utc);
  const jan1 = Date.UTC(p.y, 0, 1);
  const doy = Math.floor((utc - jan1) / DAY) + 1;
  const g = (2 * Math.PI / 365) * (doy - 1 + (p.h - 12) / 24);
  return 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
}

// ------------------------------------------------------------------ 음력
export function lunarToSolar(y, m, d, leap = false) {
  const tab = lunarTab();
  if (!tab.has(y)) throw new SajuError(`음력 표는 1900~2049년만 있어요 (${y}년)`);
  const [start, leapm, bits] = tab.get(y);
  if (leap && leapm !== m) {
    throw new SajuError(`음력 ${y}년에는 윤${m}월이 없어요` + (leapm ? ` (그해 윤달은 윤${leapm}월)` : " (그해는 윤달 없음)"));
  }
  const order = [];
  for (let mm = 1; mm <= 12; mm++) { order.push([mm, false]); if (mm === leapm) order.push([mm, true]); }
  let off = 0;
  for (let i = 0; i < order.length; i++) {
    const [mm, lp] = order[i];
    const length = bits[i] === "1" ? 30 : 29;
    if (mm === m && lp === !!leap) {
      if (!(d >= 1 && d <= length)) throw new SajuError(`음력 ${y}년 ${leap ? "윤" : ""}${m}월은 ${length}일까지예요`);
      return fromOrdinal(start + off + d - 1);
    }
    off += length;
  }
  throw new SajuError("음력 날짜를 찾지 못했어요");
}

export function solarToLunar(ms) {
  const tab = lunarTab();
  const o = ordinalOf(ms);
  for (const y of [...tab.keys()].sort((a, b) => a - b)) {
    const [start, leapm, bits] = tab.get(y);
    let total = 0;
    for (const b of bits) total += b === "1" ? 30 : 29;
    if (start <= o && o < start + total) {
      let off = o - start;
      const order = [];
      for (let mm = 1; mm <= 12; mm++) { order.push([mm, false]); if (mm === leapm) order.push([mm, true]); }
      for (let i = 0; i < order.length; i++) {
        const [mm, lp] = order[i];
        const length = bits[i] === "1" ? 30 : 29;
        if (off < length) return { year: y, month: mm, day: off + 1, leap: lp };
        off -= length;
      }
    }
  }
  return null;
}

// ------------------------------------------------------------------ 기둥
export const gz = (i) => GAN[((i % 10) + 10) % 10] + ZHI[((i % 12) + 12) % 12];
export const gzKo = (i) => GAN_KO[((i % 10) + 10) % 10] + ZHI_KO[((i % 12) + 12) % 12];

export function gzIndex(g, z) {
  for (let i = 0; i < 60; i++) if (i % 10 === g && i % 12 === z) return i;
  throw new Error("gzIndex");
}

export const dayIndex = (ms) => ((ordinalOf(ms) + 14) % 60 + 60) % 60;

const YIN_GAN = { 0: 2, 5: 2, 1: 4, 6: 4, 2: 6, 7: 6, 3: 8, 8: 8, 4: 0, 9: 0 };

/** UTC 순간 → [해 간지 번호, 달 간지 번호, 직전 절, 다음 절]. 절은 [시각, 해, 절기번호]. */
export function yearMonthIndex(utc) {
  const y = parts(utc).y;
  const tt = terms();
  if (!tt.has(y) || (!tt.has(y - 1) && !tt.has(y + 1))) throw new SajuError(`사주 계산은 1900~2100년만 돼요 (${y}년)`);
  const jies = [];
  for (const yy of [y - 1, y, y + 1]) {
    if (!tt.has(yy)) continue;
    for (const j of JIE_INDEX) jies.push([termTime(yy, j), yy, j]);
  }
  jies.sort((a, b) => a[0] - b[0]);
  let prev = null, nxt = null;
  for (const it of jies) {
    if (it[0] <= utc) prev = it;
    else if (nxt === null) nxt = it;
  }
  if (!prev || !nxt) throw new SajuError("사주 계산은 1900~2100년만 돼요");
  const pj = prev[2];
  const sy = utc >= termTime(y, 2) ? y : y - 1;      // 해는 입춘 기준
  const yidx = ((sy - 4) % 60 + 60) % 60;
  const mz = JIE_MONTH_ZHI[pj];
  const mg = (YIN_GAN[yidx % 10] + ((mz - 2) % 12 + 12) % 12) % 10;   // 오호둔
  return [yidx, gzIndex(mg, mz), prev, nxt];
}

export const hourBranch = (h, m) => Math.floor((h * 60 + m + 60) / 120) % 12;

export function tenGod(dm, other) {
  const a = GAN_WX[dm], b = GAN_WX[other];
  const same = (dm % 2) === (other % 2);
  const rel = ((b - a) % 5 + 5) % 5;    // 0 같음, 1 내가 생함, 2 내가 극함, 3 나를 극함, 4 나를 생함
  return { 0: 0, 1: 2, 2: 4, 3: 6, 4: 8 }[rel] + (same ? 0 : 1);
}

export function stageOf(gan, zhi) {
  const s = STAGE_START[gan];
  return gan % 2 === 0 ? ((zhi - s) % 12 + 12) % 12 : ((s - zhi) % 12 + 12) % 12;
}

// ------------------------------------------------------------------ 관계(합·충·형·해·파·원진)
const pk = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
const setOf = (pairs) => new Set(pairs.map(([a, b]) => pk(a, b)));

const GAN_HE = new Map([[pk(0, 5), "土"], [pk(1, 6), "金"], [pk(2, 7), "水"], [pk(3, 8), "木"], [pk(4, 9), "火"]]);
const GAN_CHONG = setOf([[0, 6], [1, 7], [2, 8], [3, 9]]);
const ZHI_LIUHE = new Map([[pk(0, 1), "土"], [pk(2, 11), "木"], [pk(3, 10), "火"], [pk(4, 9), "金"], [pk(5, 8), "水"], [pk(6, 7), "火"]]);
const SANHE = [[[8, 0, 4], "水"], [[11, 3, 7], "木"], [[2, 6, 10], "火"], [[5, 9, 1], "金"]];
const FANGHE = [[[2, 3, 4], "木"], [[5, 6, 7], "火"], [[8, 9, 10], "金"], [[11, 0, 1], "水"]];
const ZHI_CHONG = setOf([0, 1, 2, 3, 4, 5].map((i) => [i, (i + 6) % 12]));
const ZHI_HAI = setOf([[0, 7], [1, 6], [2, 5], [3, 4], [8, 11], [9, 10]]);
const ZHI_PO = setOf([[0, 9], [1, 4], [2, 11], [3, 6], [5, 8], [7, 10]]);
const YUANJIN = setOf([[0, 7], [1, 6], [2, 9], [3, 8], [4, 11], [5, 10]]);
const XING3 = [[[2, 5, 8], "무은지형(寅巳申)"], [[1, 10, 7], "지세지형(丑戌未)"]];
const XING_ZIMAO = pk(0, 3);
const SELF_XING = new Set([4, 6, 9, 11]);

export const HARMONY_TYPES = new Set(["천간합", "육합", "삼합", "반합", "방합"]);
export const CONFLICT_TYPES = new Set(["천간충", "충", "형", "해", "파", "원진", "자형"]);

/** pillars: [[gan,zhi]...], labels: 이름들 → [{type, where, what}...] */
export function relations(pillars, labels) {
  const out = [];
  const push = (type, where, what) => out.push({ type, where, what });
  const n = pillars.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const [gi, zi] = pillars[i], [gj, zj] = pillars[j];
      const pair = `${labels[i]}–${labels[j]}`;
      if (gi !== null && gj !== null) {
        const k = pk(gi, gj);
        if (GAN_HE.has(k)) push("천간합", pair, `${GAN[gi]}${GAN[gj]} 합 → ${GAN_HE.get(k)}`);
        if (GAN_CHONG.has(k)) push("천간충", pair, `${GAN[gi]}${GAN[gj]} 충`);
      }
      if (zi === null || zj === null) continue;
      const k = pk(zi, zj);
      if (ZHI_LIUHE.has(k)) push("육합", pair, `${ZHI[zi]}${ZHI[zj]} 합 → ${ZHI_LIUHE.get(k)}`);
      if (ZHI_CHONG.has(k)) push("충", pair, `${ZHI[zi]}${ZHI[zj]} 충`);
      if (ZHI_HAI.has(k)) push("해", pair, `${ZHI[zi]}${ZHI[zj]} 해`);
      if (ZHI_PO.has(k)) push("파", pair, `${ZHI[zi]}${ZHI[zj]} 파`);
      if (YUANJIN.has(k)) push("원진", pair, `${ZHI[zi]}${ZHI[zj]} 원진`);
      if (k === XING_ZIMAO) push("형", pair, `${ZHI[zi]}${ZHI[zj]} 무례지형(子卯)`);
      for (const [grp, name] of XING3) {
        if (grp.includes(zi) && grp.includes(zj) && zi !== zj) push("형", pair, `${ZHI[zi]}${ZHI[zj]} ${name}`);
      }
      if (zi === zj && SELF_XING.has(zi)) push("자형", pair, `${ZHI[zi]}${ZHI[zj]} 자형`);
      for (const [grp, el] of SANHE) {
        if (grp.includes(zi) && grp.includes(zj) && zi !== zj && (grp[1] === zi || grp[1] === zj)) {
          push("반합", pair, `${ZHI[zi]}${ZHI[zj]} 반합(→${el})`);
        }
      }
    }
  }
  const zs = pillars.map((p) => p[1]).filter((z) => z !== null);
  const whereOf = (grp) => pillars.map((p, k) => (grp.includes(p[1]) ? labels[k] : null)).filter(Boolean).join("·");
  for (const [grp, el] of SANHE) {
    if (grp.every((z) => zs.includes(z))) push("삼합", whereOf(grp), `${grp.map((z) => ZHI[z]).join("")} 삼합 → ${el}`);
  }
  for (const [grp, el] of FANGHE) {
    if (grp.every((z) => zs.includes(z))) push("방합", whereOf(grp), `${grp.map((z) => ZHI[z]).join("")} 방합 → ${el}`);
  }
  return out;
}

// ------------------------------------------------------------------ 신살
const GUI = { 0: [1, 7], 4: [1, 7], 6: [1, 7], 1: [0, 8], 5: [0, 8], 2: [11, 9], 3: [11, 9], 7: [2, 6], 8: [5, 3], 9: [5, 3] };
const SHIN_TABLES = { "도화": { 8: 9, 2: 3, 5: 6, 11: 0 }, "역마": { 8: 2, 2: 8, 5: 11, 11: 5 }, "화개": { 8: 4, 2: 10, 5: 1, 11: 7 } };
const YANGREN = { 0: 3, 2: 6, 4: 6, 6: 9, 8: 0 };

export function shinsal(pillars, dayIdx) {
  const dg = pillars[2][0];
  const yz = pillars[0][1], dz = pillars[2][1];
  const names = ["년", "월", "일", "시"];
  const found = [];
  const gui = GUI[dg];
  pillars.forEach(([, z], k) => { if (z !== null && gui.includes(z)) found.push(["천을귀인", names[k], ZHI[z]]); });

  const grp = (z) => SANHE.find(([g3]) => g3.includes(z))[0];
  for (const [baseName, bz] of [["년지", yz], ["일지", dz]]) {
    const g3 = grp(bz);
    for (const [nm, tb] of Object.entries(SHIN_TABLES)) {
      const target = tb[g3[0]];
      pillars.forEach(([, z], k) => {
        if (z === target && !(baseName === "년지" && k === 0) && !(baseName === "일지" && k === 2)) {
          found.push([nm, names[k], `${ZHI[z]} (${baseName} 기준)`]);
        }
      });
    }
  }
  if (dg in YANGREN) {
    pillars.forEach(([, z], k) => { if (z === YANGREN[dg]) found.push(["양인", names[k], ZHI[z]]); });
  }
  const kuigang = [gzIndex(6, 4), gzIndex(6, 10), gzIndex(8, 4), gzIndex(8, 10), gzIndex(4, 10)];
  if (kuigang.includes(dayIdx)) found.push(["괴강", "일", gz(dayIdx)]);
  const b = (dayIdx - (dayIdx % 10)) % 12;
  const kong = [(b + 10) % 12, (b + 11) % 12];
  pillars.forEach(([, z], k) => { if (k !== 2 && kong.includes(z)) found.push(["공망", names[k], ZHI[z]]); });

  const seen = new Set(), uniq = [];
  for (const f of found) {
    const key = f.join("|");
    if (!seen.has(key)) { seen.add(key); uniq.push({ name: f[0], where: f[1], what: f[2] }); }
  }
  return { list: uniq, kong };
}

// ------------------------------------------------------------------ 입력 → 순간
const BASIS_KO = { clock: "시계 시각(표준시)", lmt: "경도 보정(지방 평균시)", true: "진태양시(경도+균시차)" };
const ZI_KO = { midnight: "0시에 날 바뀜", "23": "23시에 날 바뀜(조자시 통일)" };

function parseYmd(s) {
  const m = String(s).replace(/[./]/g, "-").split("-").map((x) => Number(x));
  if (m.length !== 3 || m.some((x) => !Number.isInteger(x))) throw new SajuError(`날짜 모양이 이상해요: ${s} (예: 1990-05-15)`);
  return m;
}

export function resolveInput({ date, time = null, lunar = false, leap = false, tz = null,
  place = null, lon = null, basis = "clock", zi = "midnight" } = {}) {
  const [y, m, d] = parseYmd(date);
  const notes = [];
  if (leap && !lunar) throw new SajuError("윤달은 음력과 같이 써야 해요");
  let sd;
  if (lunar) {
    sd = lunarToSolar(y, m, d, leap);
    notes.push(`음력 ${y}년 ${leap ? "윤" : ""}${m}월 ${d}일 = 양력 ${isoDate(sd)}`);
  } else {
    sd = Date.UTC(y, m - 1, d);
    const p = parts(sd);
    if (p.y !== y || p.mo !== m || p.d !== d) throw new SajuError(`없는 날짜예요: ${date}`);
  }
  const timeKnown = !(time === null || time === undefined || ["", "unknown", "모름", "?"].includes(String(time).trim()));
  let hh = 12, mm = 0;
  if (timeKnown) {
    let ts = String(time).trim().replace("시", ":").replace("분", "");
    if (ts.endsWith(":")) ts += "0";
    const bits = ts.split(":").slice(0, 2).map((x) => Number(x));
    if (bits.length < 2 || bits.some((x) => !Number.isInteger(x))) throw new SajuError(`시각 모양이 이상해요: ${time} (예: 14:30)`);
    [hh, mm] = bits;
    if (!(hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59)) throw new SajuError(`시각이 범위를 벗어났어요: ${time}`);
  }
  const sp = parts(sd);
  const wall = Date.UTC(sp.y, sp.mo - 1, sp.d, hh, mm);

  const tzv = tz === null || tz === undefined || tz === "" ? null : parseTz(tz);
  let utc, off, dst, tzname, stdOff;
  if (tzv === null) {
    const r = koreaLocalToUtc(wall);
    utc = r.utc; off = r.off; dst = r.dst; tzname = "Asia/Seoul";
    if (r.note && r.note[0] === "gap") {
      const what = r.note[1] ? "서머타임이 시작되며" : "표준시가 바뀌며";
      const mins = Math.round(r.note[2] * 60);
      notes.push(`${what} 시계가 ${mins}분 앞으로 당겨져서 실제로는 없던 시각이에요. 바뀌기 전 시계로 봤어요. 바뀐 뒤 시계였다면 실제로는 ${mins}분 이른 시각이에요`);
    }
    if (r.note && r.note[0] === "ambiguous") {
      const what = r.note[1] ? "서머타임이 끝나며" : "표준시가 바뀌며";
      const mins = Math.round(r.note[2] * 60);
      notes.push(`${what} 같은 시각이 두 번 지나갔어요. ${r.note[1] ? "표준시" : "먼저 지나간"} 쪽으로 봤어요. 다른 쪽이면 실제 시각이 ${mins}분 달라요`);
    }
    stdOff = off - (dst ? 1 : 0);
  } else {
    off = tzv; dst = false; utc = wall - off * HOUR; stdOff = off;
    tzname = `UTC${off >= 0 ? "+" : ""}${Number(off.toFixed(4))}`;
  }
  if (dst) {
    const dsth = off - stdOff;
    notes.push(`서머타임 기간이라 ${Math.round(dsth * 60)}분을 빼서 계산했어요 (시계 ${p2(hh)}:${p2(mm)} → 표준시 ${hhmm(wall - dsth * HOUR)})`);
  }

  let lonSrc;
  if (lon === null || lon === undefined || lon === "") {
    if (place) {
      const key = String(place).trim();
      const hit = PLACES[key] ?? PLACES[key.toLowerCase()];
      if (hit === undefined) throw new SajuError(`모르는 곳이에요: ${place}. 경도를 직접 넣어 주세요`);
      lon = hit; lonSrc = key;
    } else {
      lon = tzv === null ? 126.98 : stdOff * 15;
      lonSrc = tzv === null ? "기본값(서울)" : "시간대 중앙 경도";
    }
  } else { lon = Number(lon); lonSrc = place || "입력"; }

  const stdLocal = utc + stdOff * HOUR;
  const lmt = utc + (lon / 15) * HOUR;
  const tst = lmt + equationOfTimeMinutes(utc) * MIN;
  const bases = { clock: stdLocal, lmt, true: tst };
  if (!(basis in bases)) throw new SajuError("시간 기준은 clock / lmt / true 중 하나예요");
  return { utc, wall, solarDate: sd, timeKnown, tzname, utcOffset: off, stdOffset: stdOff, dst, lon, lonSrc, bases, basis, zi, notes };
}

const ZI_GAN = { 0: 0, 5: 0, 1: 2, 6: 2, 2: 4, 7: 4, 3: 6, 8: 6, 4: 8, 9: 8 };

export function pillarsFor(local, utc, zi = "midnight", timeKnown = true) {
  const [yidx, midx, prev, nxt] = yearMonthIndex(utc);
  const lp = parts(local);
  let dayMs = Date.UTC(lp.y, lp.mo - 1, lp.d);
  if (zi === "23" && lp.h === 23) dayMs += DAY;
  const didx = dayIndex(dayMs);
  let hidx = null;
  if (timeKnown) {
    const hz = hourBranch(lp.h, lp.mi);
    let baseDay = didx;
    if (lp.h === 23 && zi === "midnight") baseDay = (didx + 1) % 60;   // 23시 자시는 다음날 일간으로 잇는다
    hidx = gzIndex((ZI_GAN[baseDay % 10] + hz) % 10, hz);
  }
  return [yidx, midx, didx, hidx, prev, nxt];
}

// ------------------------------------------------------------------ 대운
export function daewoon(info, yidx, midx, gender, count = 10) {
  if (gender !== "m" && gender !== "f") return null;
  const yangYear = (yidx % 10) % 2 === 0;
  const forward = (yangYear && gender === "m") || (!yangYear && gender === "f");
  const utc = info.utc;
  const [, , prev, nxt] = yearMonthIndex(utc);
  const target = forward ? nxt[0] : prev[0];
  const days = Math.abs(target - utc) / DAY;
  const yearsExact = days / 3;
  const num = Math.max(1, Math.floor(yearsExact + 0.5));
  const startDate = utc + yearsExact * 365.2422 * DAY;
  const birthYear = parts(info.solarDate).y;
  const rows = [];
  for (let k = 1; k <= count; k++) {
    const idx = ((midx + (forward ? k : -k)) % 60 + 60) % 60;
    const age = num + (k - 1) * 10;
    rows.push({ index: idx, ganzhi: gz(idx), ko: gzKo(idx), age, year: birthYear + age });
  }
  return {
    forward, daysToTerm: Math.round(days * 1000) / 1000,
    startExactYears: Math.round(yearsExact * 100) / 100,
    startAge: num, startDate: isoDate(startDate), pillars: rows,
  };
}

export const yearPillarOf = (year) => ((year - 4) % 60 + 60) % 60;

// ------------------------------------------------------------------ 차트
export function buildChart(info, gender = null, years = null) {
  const local = info.bases[info.basis];
  const [yidx, midx, didx, hidx, prev, nxt] = pillarsFor(local, info.utc, info.zi, info.timeKnown);
  const idxs = [yidx, midx, didx, hidx];
  const P = idxs.map((i) => (i === null ? [null, null] : [i % 10, i % 12]));
  const dm = didx % 10;
  const labels = ["년주", "월주", "일주", "시주"];

  const pillars = P.map(([g, z], k) => {
    if (g === null) return null;
    const idx = idxs[k];
    const hid = HIDDEN[z];
    return {
      label: labels[k], ganzhi: gz(idx), ko: gzKo(idx), index: idx,
      gan: {
        hanja: GAN[g], ko: GAN_KO[g], element: WX[GAN_WX[g]], elementKo: WX_KO[GAN_WX[g]],
        yinyang: g % 2 === 0 ? "양" : "음", tenGod: k === 2 ? null : TEN_KO[tenGod(dm, g)],
      },
      zhi: {
        hanja: ZHI[z], ko: ZHI_KO[z], animal: ZHI_ANIMAL_KO[z], element: WX[ZHI_WX[z]], elementKo: WX_KO[ZHI_WX[z]],
        tenGod: TEN_KO[tenGod(dm, hid[hid.length - 1])],
        hidden: hid.map((h) => ({ hanja: GAN[h], ko: GAN_KO[h], tenGod: TEN_KO[tenGod(dm, h)] })),
        stage: STAGE_KO[stageOf(dm, z)],
      },
    };
  });

  const cnt = [0, 0, 0, 0, 0];
  for (const [g, z] of P) if (g !== null) { cnt[GAN_WX[g]] += 1; cnt[ZHI_WX[z]] += 1; }
  const w = [0, 0, 0, 0, 0];
  for (const [g, z] of P) {
    if (g === null) continue;
    w[GAN_WX[g]] += 1;
    const hid = HIDDEN[z];
    const ws = hid.length === 3 ? [0.3, 0.5, 1.0] : [0.3, 1.0];
    hid.forEach((h, i) => { w[GAN_WX[h]] += ws[i]; });
  }

  const live = P.filter((p) => p[0] !== null);
  const liveLabels = labels.filter((_, k) => P[k][0] !== null);
  const rel = relations(live, liveLabels);
  const { list: ss, kong } = shinsal(P, didx);

  const tenCount = {};
  P.forEach(([g, z], k) => {
    if (g === null) return;
    if (k !== 2) { const t = TEN_KO[tenGod(dm, g)]; tenCount[t] = (tenCount[t] || 0) + 1; }
    const t2 = TEN_KO[tenGod(dm, HIDDEN[z][HIDDEN[z].length - 1])];
    tenCount[t2] = (tenCount[t2] || 0) + 1;
  });

  // 기준(시간 기준·자시)에 따라 기둥이 달라지는지
  const variants = [];
  if (info.timeKnown) {
    for (const b of ["clock", "lmt", "true"]) {
      for (const z_ of ["midnight", "23"]) {
        const loc = info.bases[b];
        const v = pillarsFor(loc, info.utc, z_, true);
        variants.push({ basis: b, zi: z_, local: isoMin(loc), day: gz(v[2]), hour: gz(v[3]) });
      }
    }
  }
  const me = `${gz(didx)}|${hidx === null ? "" : gz(hidx)}`;
  const differs = [...new Set(variants.map((v) => `${v.day}|${v.hour}`))].filter((k) => k !== me).sort()
    .map((k) => ({ day: k.split("|")[0], hour: k.split("|")[1] }));

  const warnings = [];
  const termMarginMin = Math.min(Math.abs(info.utc - prev[0]), Math.abs(nxt[0] - info.utc)) / MIN;
  const near = Math.abs(info.utc - prev[0]) < Math.abs(nxt[0] - info.utc) ? prev : nxt;
  if (termMarginMin < 120) {
    warnings.push({ kind: "term_boundary", minutes: Math.round(termMarginMin * 10) / 10, term: TERM_NAMES_KO[near[2]], termTimeKst: kstStr(near[0]) });
  }
  if (!info.timeKnown) {
    warnings.push({ kind: "time_unknown" });
    if (termMarginMin < 12 * 60) warnings.push({ kind: "term_same_day", term: TERM_NAMES_KO[near[2]], termTimeKst: kstStr(near[0]) });
  }
  if (differs.length) warnings.push({ kind: "basis_dependent", alternatives: differs });
  if (info.timeKnown) {
    const lp = parts(local);
    const hm = lp.h * 60 + lp.mi;
    const r = ((hm - 60) % 120 + 120) % 120;
    const edge = Math.min(r, 120 - r);
    if (edge <= 10) warnings.push({ kind: "hour_boundary", minutes: edge });
  }

  const natalGroups = new Set(rel.filter((r) => r.type === "삼합" || r.type === "방합").map((r) => r.what));
  const yearNow = years && years.length ? years[0] : new Date().getUTCFullYear();
  const seunYears = years && years.length ? years : Array.from({ length: 10 }, (_, i) => yearNow + i);
  const seun = seunYears.map((yy) => {
    const i = yearPillarOf(yy);
    const tag = `${yy}년`;
    const rs = relations([...live, [i % 10, i % 12]], [...liveLabels, tag])
      .filter((r) => r.where.includes(tag) && !((r.type === "삼합" || r.type === "방합") && natalGroups.has(r.what)));
    return {
      year: yy, ganzhi: gz(i), ko: gzKo(i), animal: ZHI_ANIMAL_KO[i % 12],
      ganTen: TEN_KO[tenGod(dm, i % 10)], zhiTen: TEN_KO[tenGod(dm, HIDDEN[i % 12][HIDDEN[i % 12].length - 1])],
      relations: rs,
    };
  });

  const lun = solarToLunar(info.solarDate);
  const dw = gender ? daewoon(info, yidx, midx, gender) : null;
  const elements = {}, elementsW = {};
  for (let i = 0; i < 5; i++) { elements[WX[i]] = cnt[i]; elementsW[WX[i]] = Math.round(w[i] * 10) / 10; }

  return {
    version: VERSION,
    input: {
      solarDate: isoDate(info.solarDate), wallTime: info.timeKnown ? hhmm(info.wall) : null,
      lunar: lun, timezone: info.tzname, utc: isoMin(info.utc), dst: info.dst,
      longitude: Math.round(info.lon * 100) / 100, longitudeSource: info.lonSrc,
      basis: info.basis, basisKo: BASIS_KO[info.basis], zi: info.zi, ziKo: ZI_KO[info.zi],
      localUsed: info.timeKnown ? isoMin(local) : null, gender,
    },
    pillars,
    dayMaster: { hanja: GAN[dm], ko: GAN_KO[dm], element: WX[GAN_WX[dm]], elementKo: WX_KO[GAN_WX[dm]], yinyang: dm % 2 === 0 ? "양" : "음" },
    elements, elementsWeighted: elementsW, tenGodsCount: tenCount,
    relations: rel, shinsal: ss, kongmang: kong.map((k) => ZHI[k]),
    terms: { prev: { name: TERM_NAMES_KO[prev[2]], kst: kstStr(prev[0]) }, next: { name: TERM_NAMES_KO[nxt[2]], kst: kstStr(nxt[0]) } },
    daewoon: dw, seun, variants, warnings, notes: info.notes,
  };
}

/** 한 줄로 쓰는 '확인할 점' */
export function warnText(w) {
  switch (w.kind) {
    case "term_boundary":
      return `절기가 바뀌는 때(${w.term}, ${w.termTimeKst})와 ${w.minutes}분 차이예요. 태어난 시각이 조금만 달라도 월주${w.term === "입춘" ? "와 년주(띠)" : ""}가 바뀌어요. 출생 시각을 정확히 확인해 주세요.`;
    case "time_unknown":
      return "태어난 시각을 몰라서 시주는 비웠어요. 대운 시작 나이도 정오 기준이라 조금 다를 수 있어요.";
    case "term_same_day":
      return `절기가 바뀌는 때(${w.term}, ${w.termTimeKst})와 태어난 날이 가까워서, 시각을 모르면 월주${w.term === "입춘" ? "와 년주(띠)" : ""}가 확실하지 않아요.`;
    case "basis_dependent":
      return `시간 기준(시계 시각·경도 보정·진태양시)이나 자시 처리를 다르게 하면 기둥이 달라져요 → ${w.alternatives.map((a) => `일주 ${a.day}${a.hour ? `·시주 ${a.hour}` : ""}`).join(", ")}. 만세력 앱마다 결과가 다를 수 있는 사주예요.`;
    case "hour_boundary":
      return `시(時)가 바뀌는 경계와 ${w.minutes}분 차이예요. 출생 시각이 몇 분만 달라도 시주가 바뀔 수 있어요.`;
    default:
      return String(w.kind);
  }
}

export const warnLevel = (w) => (["term_boundary", "term_same_day", "basis_dependent"].includes(w.kind) ? "warn" : "info");

// ------------------------------------------------------------------ 궁합
export function compat(a, b, basis = "clock", zi = "midnight") {
  const ca = buildChart(resolveInput({ ...a, basis, zi }), a.gender || null);
  const cb = buildChart(resolveInput({ ...b, basis, zi }), b.gender || null);
  const pa = ca.pillars.filter(Boolean).map((p) => [p.index % 10, p.index % 12]);
  const pb = cb.pillars.filter(Boolean).map((p) => [p.index % 10, p.index % 12]);
  const la = ca.pillars.filter(Boolean).map((p) => "A" + p.label);
  const lb = cb.pillars.filter(Boolean).map((p) => "B" + p.label);
  const own = new Set([...ca.relations, ...cb.relations].filter((x) => x.type === "삼합" || x.type === "방합").map((x) => x.what));
  const rel = relations([...pa, ...pb], [...la, ...lb])
    .filter((r) => r.where.includes("A") && r.where.includes("B") && !((r.type === "삼합" || r.type === "방합") && own.has(r.what)));
  const da = ca.pillars[2].index % 10, db = cb.pillars[2].index % 10;
  const ea = ca.elements, eb = cb.elements;
  const lackA = Object.keys(ea).filter((k) => ea[k] === 0);
  const lackB = Object.keys(eb).filter((k) => eb[k] === 0);
  const fill = { aFillsB: lackB.filter((k) => ea[k] >= 2), bFillsA: lackA.filter((k) => eb[k] >= 2) };
  const good = rel.filter((r) => HARMONY_TYPES.has(r.type)).length;
  const bad = rel.filter((r) => CONFLICT_TYPES.has(r.type)).length;
  const dayRel = rel.filter((r) => r.where.split("–")[0] === "A일주" && r.where.split("–")[1] === "B일주");
  return {
    a: ca, b: cb, relations: rel,
    dayMaster: { aToB: TEN_KO[tenGod(da, db)], bToA: TEN_KO[tenGod(db, da)] },
    dayPillarRelations: dayRel, elementFill: fill, harmonyCount: good, conflictCount: bad,
  };
}

// ------------------------------------------------------------------ 띠별 운세
const SAMJAE = {
  8: [2, 3, 4], 0: [2, 3, 4], 4: [2, 3, 4], 2: [8, 9, 10], 6: [8, 9, 10], 10: [8, 9, 10],
  5: [11, 0, 1], 9: [11, 0, 1], 1: [11, 0, 1], 11: [5, 6, 7], 3: [5, 6, 7], 7: [5, 6, 7],
};
const SAMJAE_KO = ["들삼재", "눌삼재", "날삼재"];

export function ddiYear(targetYear) {
  const ti = yearPillarOf(targetYear);
  const tz = ti % 12;
  const rows = [];
  for (let z = 0; z < 12; z++) {
    const rel = [];
    const k = pk(z, tz);
    if (z === tz) rel.push({ type: "본명년", meaning: "내 띠의 해" });
    if (ZHI_CHONG.has(k)) rel.push({ type: "충", meaning: "부딪힘·변화·이동" });
    if (ZHI_LIUHE.has(k)) rel.push({ type: "육합", meaning: "도움·인연" });
    for (const [grp] of SANHE) if (grp.includes(z) && grp.includes(tz) && z !== tz) rel.push({ type: "삼합", meaning: "같은 편·협력" });
    for (const [grp] of FANGHE) if (grp.includes(z) && grp.includes(tz) && z !== tz) rel.push({ type: "방합", meaning: "같은 계절·뭉침" });
    if (k === XING_ZIMAO) rel.push({ type: "형", meaning: "긴장·조정" });
    for (const [grp] of XING3) if (grp.includes(z) && grp.includes(tz) && z !== tz) rel.push({ type: "형", meaning: "긴장·조정" });
    if (z === tz && SELF_XING.has(z)) rel.push({ type: "자형", meaning: "스스로 다그침" });
    if (ZHI_HAI.has(k)) rel.push({ type: "해", meaning: "작은 어긋남" });
    if (ZHI_PO.has(k)) rel.push({ type: "파", meaning: "계획 틀어짐" });
    if (YUANJIN.has(k)) rel.push({ type: "원진", meaning: "미묘한 서운함" });
    const si = SAMJAE[z].indexOf(tz);
    rows.push({
      zhi: ZHI[z], ko: ZHI_KO[z], animal: ZHI_ANIMAL_KO[z], relations: rel,
      samjae: si >= 0 ? SAMJAE_KO[si] : null,
    });
  }
  return {
    year: targetYear, ganzhi: gz(ti), ko: gzKo(ti), animal: ZHI_ANIMAL_KO[tz],
    lichunKst: terms().has(targetYear) ? kstStr(termTime(targetYear, 2)) : null, rows,
  };
}

export function ddiOfBirth({ date, time = null, lunar = false, leap = false } = {}) {
  const info = resolveInput({ date, time, lunar, leap });
  const [yidx] = yearMonthIndex(info.utc);
  const z = yidx % 12;
  const sd = info.solarDate;
  const byJan1 = ((parts(sd).y - 4) % 12 + 12) % 12;
  const lun = solarToLunar(sd);
  const bySeollal = lun ? ((lun.year - 4) % 12 + 12) % 12 : null;
  const lichun = kstStr(termTime(parts(sd).y, 2));
  return {
    zhi: ZHI[z], animal: ZHI_ANIMAL_KO[z], yearPillar: gz(yidx), z,
    byJan1: ZHI_ANIMAL_KO[byJan1], bySeollal: bySeollal === null ? null : ZHI_ANIMAL_KO[bySeollal],
    timeKnown: info.timeKnown, lichunDay: !info.timeKnown && lichun.slice(0, 10) === isoDate(sd), lichunKst: lichun,
  };
}

// ------------------------------------------------------------------ 오늘 일진
export function todayPillars(ms) {
  const p = parts(ms);
  const dayMs = Date.UTC(p.y, p.mo - 1, p.d);
  const i = dayIndex(dayMs);
  const noon = Date.UTC(p.y, p.mo - 1, p.d, 3);    // 한국 정오 ≈ UTC 03시
  const [yidx, midx, prev, nxt] = yearMonthIndex(noon);
  const out = {
    date: isoDate(dayMs), day: gz(i), dayKo: gzKo(i), month: gz(midx), monthKo: gzKo(midx),
    year: gz(yidx), yearKo: gzKo(yidx), animal: ZHI_ANIMAL_KO[i % 12], dayIndex: i,
    stage: null, termToday: null, lunar: solarToLunar(dayMs),
  };
  const day0 = dayMs - 9 * HOUR;
  for (const t of [prev, nxt]) {
    if (day0 <= t[0] && t[0] < day0 + DAY) out.termToday = { name: TERM_NAMES_KO[t[2]], hanja: TERM_NAMES_HANJA[t[2]], kst: kstStr(t[0]) };
  }
  return out;
}

/** 오늘(한국 날짜) 밀리초 */
export const kstToday = () => {
  const now = Date.now() + 9 * HOUR;
  return Math.floor(now / DAY) * DAY;
};

// ------------------------------------------------------------------ 절기표 · 음양력 변환
export function termsOfYear(year) {
  if (!terms().has(year)) throw new SajuError("절기 표는 1899~2101년만 있어요");
  return Array.from({ length: 24 }, (_, i) => ({
    name: TERM_NAMES_KO[i], hanja: TERM_NAMES_HANJA[i], kst: kstStr(termTime(year, i)),
    startsMonth: i in JIE_MONTH_ZHI ? ZHI[JIE_MONTH_ZHI[i]] : "",
  }));
}

export function convert({ date, lunar = false, leap = false }) {
  const [y, m, d] = parseYmd(date);
  if (leap && !lunar) throw new SajuError("윤달은 음력과 같이 써야 해요");
  if (lunar) {
    const sd = lunarToSolar(y, m, d, leap);
    return { solar: isoDate(sd), lunar: { year: y, month: m, day: d, leap }, ms: sd };
  }
  const ms = Date.UTC(y, m - 1, d);
  const p = parts(ms);
  if (p.y !== y || p.mo !== m || p.d !== d) throw new SajuError(`없는 날짜예요: ${date}`);
  const r = solarToLunar(ms);
  if (!r) throw new SajuError("음력 표 범위(1900~2049) 밖이에요");
  return { solar: isoDate(ms), lunar: r, ms };
}

export const WEEKDAY_KO = ["월", "화", "수", "목", "금", "토", "일"];
export const weekdayKo = (ms) => WEEKDAY_KO[(ordinalOf(ms) - 1) % 7];
