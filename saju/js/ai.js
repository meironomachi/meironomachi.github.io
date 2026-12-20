// Claude 풀이 (선택). 로그인한 사람에게만 단추를 보여 주고, Supabase 엣지 함수 saju-read 를 부른다.
// 계산은 늘 브라우저에서 끝나고, 여기로는 '이미 뽑힌 값'만 보낸다. 생년월일은 보내지 않는다.
const SUPABASE_URL = "https://eonixnwmqpiktmcaeznf.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVvbml4bndtcXBpa3RtY2Flem5mIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI3MjU3OTMsImV4cCI6MjEwODMwMTc5M30.2N_5RvUGwQUrBYEwq2EvuAoYTqa8faA9bWf2ZdDmB2U";
const AUTH_KEY = "sb-eonixnwmqpiktmcaeznf-auth-token";
const LOGIN = "/saytqtul/#/auth";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function hasSession() {
  try {
    const s = JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
    return !!(s && s.refresh_token);
  } catch { return false; }
}

let sbPromise = null;
async function client() {
  if (!sbPromise) {
    sbPromise = import("https://esm.sh/@supabase/supabase-js@2.45.4")
      .then((m) => m.createClient(SUPABASE_URL, SUPABASE_ANON_KEY));
  }
  return sbPromise;
}

/** 엣지 함수로 보낼 알맹이. 생년월일·시각은 빼고 뽑힌 값만 간다. */
function payloadOf(p) {
  if (p.kind === "chart") {
    const c = p.chart;
    return {
      kind: "chart", year: p.year,
      pillars: c.pillars.map((x) => (x ? { label: x.label, ganzhi: x.ganzhi, stem: x.gan.hanja, branch: x.zhi.hanja, stemGod: x.gan.tenGod, branchGod: x.zhi.tenGod, stage: x.zhi.stage } : null)),
      dayMaster: c.dayMaster, elements: c.elements, tenGods: c.tenGodsCount,
      relations: c.relations.map((r) => `${r.where} ${r.what}`),
      shinsal: c.shinsal.map((s) => `${s.name}(${s.where}주)`),
      kongmang: c.kongmang.join(""),
      gender: c.input.gender,
      daewoon: c.daewoon ? { forward: c.daewoon.forward, startAge: c.daewoon.startAge, pillars: c.daewoon.pillars.map((r) => `${r.age}세 ${r.ganzhi}(${r.year}년~)`) } : null,
      seun: c.seun.slice(0, 3).map((s) => ({ year: s.year, ganzhi: s.ganzhi, gods: `${s.ganTen}/${s.zhiTen}`, relations: s.relations.map((r) => `${r.where} ${r.what}`) })),
      zodiac: c.pillars[0].zhi.animal,
    };
  }
  const r = p.compat;
  const side = (c) => ({
    pillars: c.pillars.map((x) => (x ? x.ganzhi : null)), dayMaster: c.dayMaster,
    elements: c.elements, tenGods: c.tenGodsCount, zodiac: c.pillars[0].zhi.animal,
  });
  return {
    kind: "compat", a: side(r.a), b: side(r.b), dayMasterRelation: r.dayMaster,
    relations: r.relations.map((x) => `${x.where} ${x.what}`),
    dayPillar: r.dayPillarRelations.map((x) => x.what),
    harmony: r.harmonyCount, conflict: r.conflictCount, fill: r.elementFill,
  };
}

export function mount(box, p) {
  if (!box) return;
  if (!hasSession()) {
    box.innerHTML = `<div class="note"><span class="ic">·</span><div>
      <a href="${LOGIN}">meiro.kr에 로그인</a>하면 이 풀이를 Claude가 한 편의 글로 더 자세히 적어 줘요.
      위의 풀이는 로그인 없이도 늘 보여요.</div></div>`;
    return;
  }
  box.innerHTML = `<div class="btnrow"><button class="ghost" type="button" id="aigo">Claude에게 더 자세히 풀이받기</button>
    <span class="hint" style="margin:0">뽑힌 사주 값만 보내요 — 생년월일과 이름은 보내지 않아요.</span></div>
    <div class="out" id="aiout"></div>`;
  const btn = box.querySelector("#aigo");
  const out = box.querySelector("#aiout");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>풀이를 쓰는 중…';
    out.textContent = "";
    try {
      const sb = await client();
      const { data, error } = await sb.functions.invoke("saju-read", { body: payloadOf(p) });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      out.textContent = data?.text || "풀이를 받지 못했어요.";
      btn.remove();
    } catch (e) {
      const msg = e?.context?.status === 401 || e?.context?.status === 403
        ? "로그인이 풀렸거나 아직 승인되지 않은 계정이에요."
        : (e?.message || "풀이를 받지 못했어요.");
      out.innerHTML = `<div class="err">${esc(msg)}</div>`;
      btn.disabled = false;
      btn.textContent = "다시 해 보기";
    }
  });
}
