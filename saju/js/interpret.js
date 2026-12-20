// 규칙으로 쓰는 한국어 풀이. 전통 명리의 일반적인 뜻을 바탕으로, 단정하지 않고 '경향'으로 쓴다.
// 학파마다 조금씩 달라요. 재미와 자기 이해를 위한 것으로 씁니다.
import { WX, WX_KO, TEN_KO, GAN, ZHI_ANIMAL_KO, HARMONY_TYPES, CONFLICT_TYPES } from "./core.js?v=1";

// ------------------------------------------------------------------ 뜻풀이 사전
export const DAYMASTER = {
  甲: { 비유: "큰 나무", 모습: "곧고 앞장서며, 책임감과 성장 욕구가 커요", 조심: "다만 한번 정하면 잘 굽히지 않는 편이라, 물러설 자리를 미리 정해 두면 편해요." },
  乙: { 비유: "풀과 덩굴", 모습: "유연하고 적응이 빠르며, 사람 사이를 잘 엮어요", 조심: "다만 눈치를 많이 보거나 기대어 가기 쉬우니, 내 뜻을 먼저 말해 보면 좋아요." },
  丙: { 비유: "태양", 모습: "밝고 솔직하며 표현력이 좋아 눈에 잘 띄어요", 조심: "다만 시작은 빠른데 끝까지 끌고 가는 힘이 모자라기 쉬워요." },
  丁: { 비유: "촛불과 등불", 모습: "섬세하고 따뜻하게 배려하며 집중력이 좋아요", 조심: "다만 속으로 앓는 편이라, 마음을 말로 꺼내 두면 훨씬 가벼워져요." },
  戊: { 비유: "큰 산", 모습: "듬직하고 믿음이 가며 사이를 잘 중재해요", 조심: "다만 결정이 느리고 변화에 둔한 편이라, 마감을 밖에 걸어 두면 좋아요." },
  己: { 비유: "밭과 정원", 모습: "실속 있고 잘 돌보며 현실 감각이 있어요", 조심: "다만 걱정이 많고 속을 잘 안 보여서, 가까운 사람도 답답해할 수 있어요." },
  庚: { 비유: "쇠와 바위", 모습: "결단이 빠르고 의리가 있으며 밀고 나가요", 조심: "다만 말이 직설적이어서 뜻과 달리 거칠게 들릴 수 있어요." },
  辛: { 비유: "보석", 모습: "깔끔하고 미적 감각이 있으며 자존심이 단단해요", 조심: "다만 예민한 편이라 받은 상처를 오래 품기 쉬워요." },
  壬: { 비유: "바다와 강", 모습: "생각이 넓고 지혜로우며 자유로워요", 조심: "다만 관심이 여러 곳으로 흩어져 한곳에 머물기 어려워요." },
  癸: { 비유: "비와 이슬", 모습: "직관이 좋고 잘 공감하며 차분해요", 조심: "다만 걱정이 앞서서 한 발 늦게 움직이기 쉬워요." },
};

export const ELEMENT = {
  木: { 뜻: "성장·시작·기획", 채움: "초록, 숲과 공원, 아침 운동, 새로 배우기" },
  火: { 뜻: "표현·열정·드러남", 채움: "빨강, 햇볕, 사람 만나기, 말하고 쓰기" },
  土: { 뜻: "안정·중재·신뢰", 채움: "노랑, 규칙적인 생활, 오래 가는 약속" },
  金: { 뜻: "결단·정리·원칙", 채움: "흰색, 정리정돈, 매듭짓기" },
  水: { 뜻: "지혜·유연함·휴식", 채움: "검정과 파랑, 물, 충분한 잠" },
};

export const TEN_GOD = {
  비견: { 묶음: "비겁", 뜻: "형제·친구·경쟁자", 성향: "독립심과 자존심이 강하고, 내 힘으로 해내려 해요" },
  겁재: { 묶음: "비겁", 뜻: "경쟁·나눔", 성향: "승부욕이 있고 추진력이 세지만, 쓰는 돈도 함께 커요" },
  식신: { 묶음: "식상", 뜻: "표현·재능·즐거움", 성향: "꾸준한 손재주와 여유, 먹고 즐기고 만드는 힘이 있어요" },
  상관: { 묶음: "식상", 뜻: "개성·날카로운 말", 성향: "틀을 깨는 재주와 말솜씨가 있고, 답답한 걸 못 견뎌요" },
  편재: { 묶음: "재성", 뜻: "큰 돈·사업 감각", 성향: "흐름을 읽고 크게 벌이는 감각이 있어요" },
  정재: { 묶음: "재성", 뜻: "성실한 관리·저축", 성향: "꼼꼼히 모으고 지키며 계획대로 쓰는 편이에요" },
  편관: { 묶음: "관성", 뜻: "압박·카리스마", 성향: "힘든 자리를 이겨 내는 뚝심이 있어요" },
  정관: { 묶음: "관성", 뜻: "원칙·명예·직장", 성향: "규칙과 책임을 지키고 바르게 가려 해요" },
  편인: { 묶음: "인성", 뜻: "독특한 직관·전문성", 성향: "남다른 관점으로 깊이 파고들어요" },
  정인: { 묶음: "인성", 뜻: "배움·보살핌", 성향: "공부와 돌봄에 힘이 있고, 기대고 기대어 주는 자리예요" },
};

export const GROUP_WHEN_MANY = {
  비겁: "내 힘으로 해내려는 마음이 크고, 사람들과 어울리되 지지는 않으려 해요. 혼자 다 지려 하지 말고 나눠 맡기면 편해져요.",
  식상: "표현하고 만드는 쪽으로 기운이 많이 가요. 말·글·손으로 하는 일, 가르치고 보여 주는 일이 잘 맞아요.",
  재성: "현실 감각과 돈·일의 흐름을 읽는 눈이 밝아요. 벌이는 일이 많아지면 하나씩 끝맺는 연습이 도움이 돼요.",
  관성: "책임과 규칙 쪽으로 기운이 많이 가요. 맡은 자리는 잘 해내지만, 스스로를 너무 다그치지 않는 게 좋아요.",
  인성: "배우고 생각하는 힘이 커요. 받아들이는 건 빠른데, 밖으로 꺼내 쓰는 연습을 같이 하면 좋아요.",
};

export const GROUP_WHEN_NONE = {
  비겁: "혼자 버티는 힘보다 사람과 함께 가는 쪽이 편해요. 든든한 편이 있으면 훨씬 수월해져요.",
  식상: "속으로 담아 두는 편이라, 말이든 글이든 내보내는 자리를 일부러 만들면 좋아요.",
  재성: "돈과 현실을 계산하는 걸 덜 즐기는 편이에요. 숫자를 눈에 보이게 적어 두면 도움이 돼요.",
  관성: "틀에 매이지 않는 대신 스스로 정한 규칙이 느슨해지기 쉬워요. 마감과 약속을 밖에 걸어 두면 좋아요.",
  인성: "기대는 걸 어려워해서 혼자 애쓰기 쉬워요. 배우고 쉬는 시간을 일정에 넣어 두면 좋아요.",
};

export const STAGE = {
  장생: "새로 시작하는 기운", 목욕: "설레고 흔들리는 기운", 관대: "자신감이 붙는 기운",
  건록: "제 힘을 쓰는 기운", 제왕: "가장 센 기운", 쇠: "노련해지는 기운", 병: "쉬어 가는 기운",
  사: "멈추고 정리하는 기운", 묘: "안으로 저장하는 기운", 절: "끊고 새로 시작하는 기운",
  태: "잉태하고 계획하는 기운", 양: "준비하며 기르는 기운",
};

export const SHINSAL = {
  천을귀인: "어려울 때 돕는 사람이 나타나는 복이에요.",
  도화: "사람을 끄는 매력과 인기예요.",
  역마: "이동·여행·변화가 잦은 기운이에요.",
  화개: "예술과 사색, 혼자 깊이 파고드는 기운이에요.",
  양인: "강한 추진력과 승부욕이에요. 다루면 큰 힘이 돼요.",
  괴강: "기질이 뚜렷하고 앞에 서는 힘이에요.",
  공망: "그 자리의 일이 마음처럼 채워지지 않는 느낌이에요. 비워 두면 오히려 편한 자리예요.",
};

export const REL_MEAN = {
  천간합: "끌림과 협력", 육합: "가까운 인연과 도움", 삼합: "한편이 되어 모이는 힘",
  반합: "반쯤 모이는 힘", 방합: "같은 계절끼리 뭉침", 천간충: "생각이 부딪힘",
  충: "부딪힘·변화·이동", 형: "긴장과 조정", 해: "작은 어긋남", 파: "계획이 틀어짐",
  원진: "미묘하게 서운한 감정", 자형: "스스로를 다그침",
};

export const PALACE = {
  년주: "집안과 바깥", 월주: "일과 사회", 일주: "나와 배우자", 시주: "자식·미래·계획",
};

// ------------------------------------------------------------------ 글 만들기
const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);
const join = (xs) => xs.filter(Boolean).join(" ");

/** 나(일간) */
export function readDayMaster(c) {
  const dm = c.dayMaster;
  const d = DAYMASTER[dm.hanja];
  const yz = c.pillars[0].zhi;
  return join([
    `일간은 ${dm.hanja}${dm.ko}, ${dm.elementKo}(${dm.element})의 ${dm.yinyang}이에요. ${d.비유}에 비유해요.`,
    `${d.모습}. ${d.조심}`,
    `띠는 ${yz.animal}띠(년지 ${yz.hanja}, 입춘 기준)예요.`,
  ]);
}

/** 오행 균형 */
export function readElements(c) {
  const e = c.elements;
  const total = Object.values(e).reduce((a, b) => a + b, 0);
  const sorted = [...WX].sort((a, b) => e[b] - e[a]);
  const top = sorted[0];
  const many = [...WX].filter((k) => e[k] >= 3);
  const none = [...WX].filter((k) => e[k] === 0);
  const L = [`여덟 글자 가운데 ${WX_KO[WX.indexOf(top)]}(${top})이 ${e[top]}개로 가장 많아요(${pct(e[top], total)}%).`];
  if (many.length) {
    L.push(`${many.map((k) => `${WX_KO[WX.indexOf(k)]}(${ELEMENT[k].뜻})`).join("·")} 기운이 뚜렷하게 드러나요.`);
  }
  if (none.length) {
    L.push(`${none.map((k) => WX_KO[WX.indexOf(k)]).join("·")}은 여덟 글자에 없어요.`);
    L.push(`없다고 큰일은 아니고, 그 자리를 의식해서 채우면 돼요 — ${none.map((k) => `${WX_KO[WX.indexOf(k)]}은 ${ELEMENT[k].채움}`).join("; ")}.`);
  } else {
    L.push("다섯 기운이 모두 들어 있어서 한쪽으로 크게 치우치지는 않아요.");
  }
  return { text: join(L), top, many, none };
}

/** 십신 분포 */
export function readTenGods(c) {
  const t = c.tenGodsCount;
  const groups = {};
  for (const [k, v] of Object.entries(t)) {
    const g = TEN_GOD[k].묶음;
    groups[g] = (groups[g] || 0) + v;
  }
  const order = Object.entries(t).sort((a, b) => b[1] - a[1]);
  const strongG = Object.entries(groups).filter(([, v]) => v >= 3).sort((a, b) => b[1] - a[1]);
  const emptyG = ["비겁", "식상", "재성", "관성", "인성"].filter((g) => !groups[g]);
  const L = [];
  if (order.length && order[0][1] >= 2) {
    const tie = order.filter(([, v]) => v === order[0][1]).map(([k]) => k);
    L.push(`십신은 ${tie.join("·")}이 ${order[0][1]}개로 가장 많아요 — ${TEN_GOD[tie[0]].성향}`);
  } else if (order.length) {
    L.push("십신이 한 가지씩 고르게 퍼져 있어요. 어느 한쪽으로 쏠리지 않아서 자리에 따라 다른 모습이 나오는 편이에요.");
  }
  for (const [g] of strongG.slice(0, 2)) L.push(`${g}이 ${groups[g]}개로 두터워요. ${GROUP_WHEN_MANY[g]}`);
  for (const g of emptyG.slice(0, 2)) L.push(`${g}은 없어요. ${GROUP_WHEN_NONE[g]}`);
  return { text: join(L), groups, order };
}

/** 합·충·형 가운데 뜻 있는 것 두세 개 */
export function readRelations(c) {
  const rank = { 삼합: 6, 방합: 5, 충: 5, 천간합: 4, 육합: 4, 형: 3, 반합: 2, 원진: 2, 천간충: 2, 해: 1, 파: 1, 자형: 1 };
  const picked = [...c.relations].sort((a, b) => (rank[b.type] || 0) - (rank[a.type] || 0)).slice(0, 3);
  const L = picked.map((r) => {
    const where = r.where.split(/[–·]/).map((x) => PALACE[x]).filter(Boolean);
    const place = where.length ? `${[...new Set(where)].join("·")} 자리에서 ` : "";
    return `${r.where} ${r.what} — ${place}${REL_MEAN[r.type] || r.type}이 있어요.`;
  });
  if (!picked.length) L.push("원국 안에 두드러지는 합·충은 없어요. 그만큼 기복이 덜한 구성이에요.");
  const stars = c.shinsal.filter((s) => s.name !== "공망").slice(0, 3)
    .map((s) => `${s.name}(${s.where}주): ${SHINSAL[s.name] || ""}`);
  const kong = c.shinsal.filter((s) => s.name === "공망");
  return { text: join(L), stars, kongWhere: kong.map((k) => k.where) };
}

/** 지금 대운과 다음 대운 */
export function readDaewoon(c, nowYear = new Date().getFullYear()) {
  const dw = c.daewoon;
  if (!dw) return { text: "대운은 성별을 넣어야 계산할 수 있어요.", now: null, next: null };
  const rows = dw.pillars;
  let i = -1;
  for (let k = 0; k < rows.length; k++) if (rows[k].year <= nowYear) i = k;
  const now = i >= 0 ? rows[i] : null;
  const next = i + 1 < rows.length ? rows[i + 1] : null;
  const dm = GAN.indexOf(c.dayMaster.hanja);
  const L = [`대운은 ${dw.forward ? "순행" : "역행"}하고, 만 ${dw.startAge}세 무렵(${dw.startDate})부터 시작해요.`];
  if (!now) {
    L.push(`아직 첫 대운(${rows[0].ganzhi} ${rows[0].ko}, ${rows[0].year}년~) 전이에요.`);
  } else {
    L.push(`지금은 ${now.ganzhi} ${now.ko} 대운(${now.year}년, 만 ${now.age}세~)이에요.`);
    const g = tenOf(dm, now.index % 10);
    L.push(`천간 십신이 ${g}이라, 이 10년은 ${TEN_GOD[g].뜻} 쪽으로 무게가 실려요.`);
  }
  if (next) {
    const g2 = tenOf(dm, next.index % 10);
    L.push(`다음은 ${next.year}년부터 ${next.ganzhi} ${next.ko} 대운(${g2})이에요. 대운이 바뀌는 앞뒤 1~2년은 변화가 크게 느껴질 수 있어요.`);
  }
  return { text: join(L), now, next };
}

function tenOf(dmIdx, ganIdx) {
  const a = [0, 0, 1, 1, 2, 2, 3, 3, 4, 4];
  const rel = ((a[ganIdx] - a[dmIdx]) % 5 + 5) % 5;
  const same = (dmIdx % 2) === (ganIdx % 2);
  return TEN_KO[{ 0: 0, 1: 2, 2: 4, 3: 6, 4: 8 }[rel] + (same ? 0 : 1)];
}

/** 그해(세운) */
export function readSeun(c, year) {
  const s = c.seun.find((x) => x.year === year) || c.seun[0];
  if (!s) return { text: "", s: null };
  const L = [`${s.year}년은 ${s.ganzhi} ${s.ko}, ${s.animal}의 해예요.`,
    `내 일간에서 보면 천간은 ${s.ganTen}(${TEN_GOD[s.ganTen].뜻}), 지지는 ${s.zhiTen}(${TEN_GOD[s.zhiTen].뜻})이에요.`,
    `올해의 주제는 ${TEN_GOD[s.ganTen].성향}`];
  const good = s.relations.filter((r) => HARMONY_TYPES.has(r.type));
  const bad = s.relations.filter((r) => CONFLICT_TYPES.has(r.type));
  const where = (r) => {
    const p = r.where.split(/[–·]/).map((x) => PALACE[x]).filter(Boolean);
    return p.length ? [...new Set(p)].join("·") : "";
  };
  if (good.length) L.push(`원국과 ${good.map((r) => `${r.what}(${where(r)})`).join(", ")} — 그 자리에서 도움과 인연이 움직여요.`);
  if (bad.length) L.push(`${bad.map((r) => `${r.what}(${where(r)})`).join(", ")} — 그 자리에서 변화나 조정이 생기기 쉬워요. 나쁜 일이라기보다 움직이는 자리로 보면 돼요.`);
  if (!good.length && !bad.length) L.push("원국과 크게 부딪히거나 묶이는 것은 없어서, 무난하게 흘러가는 해예요.");
  return { text: join(L), s };
}

/** 한 줄 정리와 실천 팁 */
export function readSummary(c, nowYear = new Date().getFullYear()) {
  const dm = c.dayMaster;
  const el = readElements(c);
  const tg = readTenGods(c);
  const top = tg.order[0];
  const strong = top && top[1] >= 2 ? top[0] : null;
  const line = `${DAYMASTER[dm.hanja].비유} 같은 ${dm.hanja}${dm.ko} 일간에 ${WX_KO[WX.indexOf(el.top)]} 기운이 두텁고, ${strong ? `${strong}이 도드라지는` : "십신이 고르게 퍼진"} 사주예요.`;
  let tip;
  if (el.none.length) {
    const k = el.none[0];
    tip = `이번 달에 하나만 해 본다면 — ${WX_KO[WX.indexOf(k)]} 채우기: ${ELEMENT[k].채움} 가운데 하나를 생활에 넣어 보세요.`;
  } else if (top && TEN_GOD[top[0]].묶음 === "식상") {
    tip = "이번 달에 하나만 해 본다면 — 머릿속에 있는 걸 밖으로 꺼내 보세요. 짧은 글이든 만들기든 상관없어요.";
  } else if (top && TEN_GOD[top[0]].묶음 === "관성") {
    tip = "이번 달에 하나만 해 본다면 — 스스로에게 거는 기준을 한 칸만 낮춰 보세요. 쉬는 시간도 일정에 적어 두면 좋아요.";
  } else {
    tip = "이번 달에 하나만 해 본다면 — 가장 미뤄 둔 일 하나를 골라 마감 날짜를 적어 보세요.";
  }
  return { line, tip, year: nowYear };
}

/** 쪽 전체 풀이를 한 번에 */
export function readAll(c, nowYear = new Date().getFullYear()) {
  return {
    dayMaster: readDayMaster(c),
    elements: readElements(c),
    tenGods: readTenGods(c),
    relations: readRelations(c),
    daewoon: readDaewoon(c, nowYear),
    seun: readSeun(c, nowYear),
    summary: readSummary(c, nowYear),
  };
}

// ------------------------------------------------------------------ 궁합 풀이
export function readCompat(r) {
  const L = [];
  const { aToB, bToA } = r.dayMaster;
  L.push(`일간끼리 보면, 가에게 나는 ${aToB}(${TEN_GOD[aToB].뜻}), 나에게 가는 ${bToA}(${TEN_GOD[bToA].뜻})예요.`);
  const pair = `${TEN_GOD[aToB].묶음}·${TEN_GOD[bToA].묶음}`;
  if (TEN_GOD[aToB].묶음 === TEN_GOD[bToA].묶음 && TEN_GOD[aToB].묶음 === "비겁") {
    L.push("서로를 친구이자 경쟁자로 느끼기 쉬워요. 편하지만 비교가 생기면 서운해질 수 있어요.");
  } else if (pair.includes("재성") && pair.includes("관성")) {
    L.push("한쪽은 현실을, 한쪽은 책임을 맡는 식으로 역할이 갈리기 쉬워요. 역할을 말로 정해 두면 편해요.");
  } else if (pair.includes("인성") && pair.includes("식상")) {
    L.push("한쪽이 돌보고 한쪽이 펼치는 짝이에요. 잘 맞지만 돌보는 쪽이 지치지 않게 살펴 주세요.");
  }
  if (r.dayPillarRelations.length) {
    L.push(`일주끼리(배우자 자리) ${r.dayPillarRelations.map((x) => `${x.what}(${REL_MEAN[x.type]})`).join(", ")}이 있어요.`);
  } else {
    L.push("일주끼리는 특별한 합도 충도 없어요. 서로 간섭이 적은 편이에요.");
  }
  L.push(`두 사주 사이의 합은 ${r.harmonyCount}개, 부딪힘(충·형·해·파·원진)은 ${r.conflictCount}개예요.`);
  const f = r.elementFill;
  if (f.aFillsB.length || f.bFillsA.length) {
    const xs = [...f.aFillsB.map((k) => `가가 나에게 없는 ${WX_KO[WX.indexOf(k)]}을`), ...f.bFillsA.map((k) => `나가 가에게 없는 ${WX_KO[WX.indexOf(k)]}을`)];
    L.push(`${xs.join(", ")} 채워 줘요.`);
  }
  if (r.conflictCount > r.harmonyCount) {
    L.push("부딪힘이 더 많다고 안 맞는 사이라는 뜻은 아니에요. 변화가 잦은 만큼 서로의 속도를 자주 맞춰 보면 좋아요.");
  } else if (r.harmonyCount) {
    L.push("묶이는 자리가 많아요. 편한 대신 둘이 함께 움직이느라 각자의 일이 늦어지지 않게만 보면 돼요.");
  }
  return join(L);
}

// ------------------------------------------------------------------ 띠별 운세 풀이
const DDI_LINE = {
  본명년: "내 띠의 해예요. 한 바퀴 돌아 새로 시작하는 느낌이라 마음이 들뜨기 쉬워요.",
  충: "올해와 부딪혀요. 이사·이직·여행처럼 움직임이 생기기 쉬운 해예요.",
  육합: "올해와 잘 맞아요. 도와주는 사람과 인연이 붙는 해예요.",
  삼합: "올해와 한편이 돼요. 같이 하는 일이 잘 풀려요.",
  방합: "올해와 같은 계절이라 기운이 뭉쳐요.",
  형: "긴장과 조정이 있는 해예요. 서류와 약속을 꼼꼼히 보면 좋아요.",
  자형: "스스로를 다그치기 쉬운 해예요. 쉬는 날을 먼저 잡아 두세요.",
  해: "작게 어긋나는 일이 생길 수 있어요. 일정을 여유 있게 잡으세요.",
  파: "계획이 틀어지기 쉬워요. 대안을 하나 더 두면 편해요.",
  원진: "미묘하게 서운한 감정이 생기기 쉬워요. 말로 풀어 두세요.",
};

export function readDdiRow(row, year) {
  if (!row.relations.length && !row.samjae) return `${year}년과 특별한 충도 합도 없어요. 큰 기복 없이 무난하게 흘러가는 해예요.`;
  const L = row.relations.map((r) => DDI_LINE[r.type]).filter(Boolean);
  if (row.samjae) L.push(`삼재 가운데 ${row.samjae}예요. 나쁜 일이 생긴다는 뜻이 아니라, 무리하지 말라는 신호로 보면 돼요.`);
  return join([...new Set(L)]);
}

export const DDI_FOOT = [
  "띠별 운세는 태어난 해의 지지 하나만 보는 아주 큰 그림이에요. 같은 띠라도 사주 전체에 따라 많이 달라요.",
  "띠는 1월 1일이나 설날이 아니라 입춘에 바뀌어요. 1~2월에 태어났다면 생일로 확인해 보세요.",
];

export const DISCLAIMER = "사주는 재미와 자기 이해를 위한 것이에요. 건강·돈·법·진로의 큰 결정은 사주로 정하지 말고 전문가와 본인 판단을 먼저 보세요.";
