// 만세력 — 화면. 주소의 # 뒤로 네 쪽을 오간다.
import * as S from "./core.js?v=1";
import * as I from "./interpret.js?v=1";
import * as AI from "./ai.js?v=1";

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const el = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const wxClass = (e) => `e-${e}`;

const KEY = "meiro-saju";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const write = (o) => { try { localStorage.setItem(KEY, JSON.stringify({ ...read(), ...o })); } catch {} };

const THEME = "meiro-theme";
function initTheme() {
  try { const t = localStorage.getItem(THEME); if (t) document.documentElement.dataset.theme = t; } catch {}
  $("#theme")?.addEventListener("click", () => {
    const cur = document.documentElement.dataset.theme
      || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const nx = cur === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nx;
    try { localStorage.setItem(THEME, nx); } catch {}
  });
}

// ------------------------------------------------------------------ 입력 조각
const PLACE_OPTS = ["", ...Object.keys(S.PLACES)];
const THIS_YEAR = new Date().getFullYear();

function askFields(p = "", v = {}) {
  const pl = (n) => `${p}${n}`;
  return `
  <div class="row">
    <div>
      <label for="${pl("date")}">생년월일</label>
      <input type="date" id="${pl("date")}" name="date" required min="1900-01-01" max="2100-12-31" value="${esc(v.date || "")}">
    </div>
    <div>
      <label for="${pl("cal")}">양력 / 음력</label>
      <select id="${pl("cal")}" name="cal">
        <option value="solar"${v.cal !== "lunar" && v.cal !== "leap" ? " selected" : ""}>양력</option>
        <option value="lunar"${v.cal === "lunar" ? " selected" : ""}>음력(평달)</option>
        <option value="leap"${v.cal === "leap" ? " selected" : ""}>음력 윤달</option>
      </select>
    </div>
  </div>
  <div class="row">
    <div>
      <label for="${pl("time")}">태어난 시각 <span style="font-weight:600">— 모르면 비워 두세요</span></label>
      <input type="time" id="${pl("time")}" name="time" value="${esc(v.time || "")}">
    </div>
    <div>
      <label>성별 <span style="font-weight:600">— 대운 방향에 써요</span></label>
      <div class="seg">
        <label><input type="radio" name="${pl("gender")}" value=""${!v.gender ? " checked" : ""}><span>안 밝힘</span></label>
        <label><input type="radio" name="${pl("gender")}" value="m"${v.gender === "m" ? " checked" : ""}><span>남</span></label>
        <label><input type="radio" name="${pl("gender")}" value="f"${v.gender === "f" ? " checked" : ""}><span>여</span></label>
      </div>
    </div>
  </div>`;
}

function advFields(p = "", v = {}) {
  const pl = (n) => `${p}${n}`;
  return `
  <details class="more">
    <summary>자세한 기준 (태어난 곳 · 시간 기준 · 자시)</summary>
    <div>
      <div class="row">
        <div>
          <label for="${pl("place")}">태어난 곳</label>
          <select id="${pl("place")}" name="place">
            ${PLACE_OPTS.map((k) => `<option value="${esc(k)}"${v.place === k ? " selected" : ""}>${k || "정하지 않음(서울 경도)"}</option>`).join("")}
          </select>
          <p class="hint">경도 보정을 쓸 때만 영향을 줘요.</p>
        </div>
        <div>
          <label for="${pl("basis")}">시간 기준</label>
          <select id="${pl("basis")}" name="basis">
            <option value="clock"${v.basis !== "lmt" && v.basis !== "true" ? " selected" : ""}>시계 시각 (대부분의 만세력)</option>
            <option value="lmt"${v.basis === "lmt" ? " selected" : ""}>경도 보정 (서울이면 약 32분 늦춤)</option>
            <option value="true"${v.basis === "true" ? " selected" : ""}>진태양시 (경도 + 균시차)</option>
          </select>
        </div>
        <div>
          <label for="${pl("zi")}">자시(子時)</label>
          <select id="${pl("zi")}" name="zi">
            <option value="midnight"${v.zi !== "23" ? " selected" : ""}>0시에 날이 바뀜 (기본)</option>
            <option value="23"${v.zi === "23" ? " selected" : ""}>23시에 날이 바뀜 (조자시 통일)</option>
          </select>
        </div>
      </div>
      <p class="hint">만세력 앱마다 결과가 다른 이유는 거의 이 두 가지예요. 서머타임(1948~1960, 1987~1988)과 옛 한국표준시(UTC+8:30)는 늘 저절로 반영돼요.</p>
    </div>
  </details>`;
}

function readForm(form, p = "") {
  const g = (n) => form.elements[n]?.value ?? "";
  const cal = g("cal");
  return {
    date: g("date"), time: g("time") || null,
    lunar: cal === "lunar" || cal === "leap", leap: cal === "leap", cal,
    gender: (form.querySelector(`input[name="${p}gender"]:checked`) || {}).value || null,
    place: g("place") || null, basis: g("basis") || "clock", zi: g("zi") || "midnight",
  };
}

// ------------------------------------------------------------------ 공통 조각
function noteList(chart) {
  const L = [];
  for (const n of chart.notes) L.push(`<div class="note"><span class="ic">※</span><div>${esc(n)}</div></div>`);
  for (const w of chart.warnings) {
    const lv = S.warnLevel(w);
    L.push(`<div class="note${lv === "warn" ? " warn" : ""}"><span class="ic">${lv === "warn" ? "⚠" : "·"}</span><div>${esc(S.warnText(w))}</div></div>`);
  }
  return L.join("");
}

function pillarTable(chart) {
  const cols = [...chart.pillars].reverse();
  const head = ["시주", "일주", "월주", "년주"];
  const cell = (p, f) => (p === null ? '<td class="n">—</td>' : f(p));
  const rows = [
    ["천간 십신", (p) => `<td>${p.label === "일주" ? "<b>일간(나)</b>" : esc(p.gan.tenGod)}</td>`],
    ["천간", (p) => `<td class="${wxClass(p.gan.element)}${p.label === "일주" ? " me" : ""}"><span class="gz"><b>${p.gan.hanja}</b><small>${p.gan.ko} · ${p.gan.elementKo}${p.gan.yinyang}</small></span></td>`],
    ["지지", (p) => `<td class="${wxClass(p.zhi.element)}"><span class="gz"><b>${p.zhi.hanja}</b><small>${p.zhi.ko} · ${p.zhi.elementKo} · ${p.zhi.animal}</small></span></td>`],
    ["지지 십신", (p) => `<td>${esc(p.zhi.tenGod)}</td>`],
    ["지장간", (p) => `<td class="hid">${p.zhi.hidden.map((h) => `${h.hanja}<small style="color:var(--mute)">${h.ko}</small>`).join(" ")}</td>`],
    ["12운성", (p) => `<td>${esc(p.zhi.stage)}</td>`],
  ];
  return `<div class="chart"><table class="pil">
    <thead><tr><th scope="col"><span class="sr-only">구분</span></th>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([n, f]) => `<tr><th scope="row">${n}</th>${cols.map((p) => cell(p, f)).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

function elementBars(chart) {
  const e = chart.elements, w = chart.elementsWeighted;
  const max = Math.max(...Object.values(e), 1);
  return `<div class="bars">${[...S.WX].map((k, i) => `
    <div class="bar ${wxClass(k)}${e[k] === 0 ? " zero" : ""}">
      <i><span class="dot"></span>${S.WX_KO[i]} ${k}</i>
      <span class="t"><span style="width:${Math.round((e[k] / max) * 100)}%"></span></span>
      <b>${e[k]}</b>
    </div>`).join("")}</div>
  <p class="hint">숫자는 여덟 글자에 드러난 개수예요. 지장간까지 넣은 세기(참고): ${[...S.WX].map((k, i) => `${S.WX_KO[i]} ${w[k]}`).join(" · ")}</p>`;
}

function daewoonStrip(chart, nowYear) {
  const dw = chart.daewoon;
  if (!dw) return `<p class="lead">성별을 넣으면 10년 단위 대운을 보여 드려요.</p>`;
  let cur = -1;
  dw.pillars.forEach((r, i) => { if (r.year <= nowYear) cur = i; });
  const dmIdx = S.GAN.indexOf(chart.dayMaster.hanja);
  return `<div class="scroll"><div class="dw">${dw.pillars.map((r, i) => `
    <div class="${wxClass(S.WX[[0, 0, 1, 1, 2, 2, 3, 3, 4, 4][r.index % 10]])}${i === cur ? " now" : ""}">
      <span class="k">만 ${r.age}세</span><b>${r.ganzhi}</b><small>${r.ko}</small>
      <small>${S.TEN_KO[S.tenGod(dmIdx, r.index % 10)]}</small><small>${r.year}년~</small>
    </div>`).join("")}</div></div>
  <p class="hint">${dw.forward ? "순행" : "역행"} · 만 ${dw.startAge}세(정확히는 ${dw.startExactYears}세, ${dw.startDate} 무렵)부터 시작해요. 대운이 바뀌는 앞뒤 1~2년은 변화가 크게 느껴질 수 있어요.</p>`;
}

function seunTable(chart, nowYear) {
  return `<div class="scroll"><table class="grid">
    <thead><tr><th>해</th><th>간지</th><th>십신 (천간 / 지지)</th><th>원국과의 관계</th></tr></thead>
    <tbody>${chart.seun.map((s) => `<tr${s.year === nowYear ? ' class="now"' : ""}>
      <td class="n">${s.year}</td>
      <td class="n">${s.ganzhi} <span style="color:var(--mute)">${s.ko}·${s.animal}</span></td>
      <td>${esc(s.ganTen)} / ${esc(s.zhiTen)}</td>
      <td>${s.relations.length ? s.relations.map((r) => `<span class="chip ${S.HARMONY_TYPES.has(r.type) ? "hap" : "chung"}">${esc(r.where.split("–")[0])} ${esc(r.what)}</span>`).join(" ") : "<span style='color:var(--mute)'>—</span>"}</td>
    </tr>`).join("")}</tbody></table></div>`;
}

// ------------------------------------------------------------------ 쪽 1: 사주
function viewChart(root) {
  const v = read().me || {};
  root.innerHTML = `
    <div class="wrap">
      <div class="card">
        <h2>사주 한 장</h2>
        <p>생년월일시를 넣으면 네 기둥과 오행·십신·대운·세운을 뽑고, 풀이를 적어 드려요.</p>
        <form class="ask" id="f" style="margin-top:16px">
          ${askFields("", v)}
          ${advFields("", v)}
          <div class="btnrow"><button class="go" type="submit">사주 보기</button></div>
        </form>
      </div>
      <div id="out"></div>
    </div>`;
  const form = $("#f", root);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = readForm(form);
    if (!q.date) return;
    write({ me: q });
    drawChart($("#out", root), q);
  });
  if (v.date) drawChart($("#out", root), v);
}

function drawChart(out, q) {
  let chart;
  try {
    chart = S.buildChart(S.resolveInput(q), q.gender);
  } catch (err) {
    out.innerHTML = `<div class="sec"><div class="err">${esc(err.message)}</div></div>`;
    return;
  }
  const nowYear = THIS_YEAR;
  const r = I.readAll(chart, nowYear);
  const inp = chart.input;
  const lun = inp.lunar;
  const dm = chart.dayMaster;

  out.innerHTML = `
  <div class="sec">
    <h2>사주팔자 <small>${esc(inp.solarDate)}${lun ? ` · 음력 ${lun.year}.${lun.leap ? "윤" : ""}${lun.month}.${lun.day}` : ""} · ${inp.wallTime ? esc(inp.wallTime) : "시각 모름"}</small></h2>
    ${pillarTable(chart)}
    <p class="hint">${inp.wallTime ? `시간 기준 ${esc(inp.basisKo)} → 사주에 쓴 시각 ${esc(inp.localUsed)} · 자시 ${esc(inp.ziKo)} · 경도 ${inp.longitude}° (${esc(inp.longitudeSource)}) · ` : ""}직전 절기 ${esc(chart.terms.prev.name)} ${esc(chart.terms.prev.kst)} / 다음 절기 ${esc(chart.terms.next.name)} ${esc(chart.terms.next.kst)}</p>
    ${noteList(chart)}
  </div>

  <div class="sec">
    <h2>나 — 일간 ${dm.hanja}${dm.ko}</h2>
    <div class="read"><p class="big">${esc(r.summary.line)}</p><p>${esc(r.dayMaster)}</p></div>
  </div>

  <div class="sec">
    <h2>오행 균형</h2>
    ${elementBars(chart)}
    <div class="read" style="margin-top:12px"><p>${esc(r.elements.text)}</p></div>
  </div>

  <div class="sec">
    <h2>십신 분포</h2>
    <div class="chips">${Object.entries(chart.tenGodsCount).sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `<span class="chip${n >= 3 ? " on" : ""}">${esc(k)} ${n}</span>`).join("")}</div>
    <div class="read" style="margin-top:12px"><p>${esc(r.tenGods.text)}</p></div>
  </div>

  <div class="sec">
    <h2>합 · 충 · 신살</h2>
    <div class="chips">${chart.relations.map((x) => `<span class="chip ${S.HARMONY_TYPES.has(x.type) ? "hap" : "chung"}">${esc(x.where)} ${esc(x.what)}</span>`).join("") || "<span class='chip'>두드러지는 합·충 없음</span>"}</div>
    <div class="read" style="margin-top:12px"><p>${esc(r.relations.text)}</p>
      ${r.relations.stars.length ? `<p>${r.relations.stars.map(esc).join("<br>")}</p>` : ""}
      <p>공망(일주 기준)은 ${chart.kongmang.join("")}${r.relations.kongWhere.length ? ` — ${esc(r.relations.kongWhere.join("·"))}주에 있어요` : ""}. ${esc(I.SHINSAL.공망)}</p>
    </div>
  </div>

  <div class="sec">
    <h2>대운 <small>10년 단위의 큰 계절</small></h2>
    ${daewoonStrip(chart, nowYear)}
    <div class="read" style="margin-top:12px"><p>${esc(r.daewoon.text)}</p></div>
  </div>

  <div class="sec">
    <h2>세운 <small>해마다의 날씨</small></h2>
    ${seunTable(chart, nowYear)}
    <div class="read" style="margin-top:12px"><p>${esc(r.seun.text)}</p></div>
  </div>

  <div class="sec">
    <h2>한 줄 정리</h2>
    <div class="read"><p class="big">${esc(r.summary.line)}</p></div>
    <div class="tip">${esc(r.summary.tip)}</div>
    <div class="note"><span class="ic">·</span><div>${esc(I.DISCLAIMER)}</div></div>
    <div class="ai" id="ai"></div>
  </div>`;

  AI.mount($("#ai", out), { kind: "chart", chart, year: nowYear });
}

// ------------------------------------------------------------------ 쪽 2: 궁합
function viewCompat(root) {
  const v = read().pair || {};
  root.innerHTML = `
    <div class="wrap">
      <div class="card">
        <h2>궁합</h2>
        <p>두 사람의 사주를 나란히 놓고 일간 관계, 일주(배우자 자리)의 합·충, 서로 채워 주는 오행을 봐요. <b>궁합 점수는 지어내지 않아요</b> — 실제로 맺는 합과 부딪힘의 수만 세요.</p>
        <form class="ask" id="f" style="margin-top:16px">
          <div class="two">
            <div><p class="who">가 (첫 번째 사람)</p><div class="ask" style="margin-top:8px">${askFields("a", v.a || {})}</div></div>
            <div><p class="who">나 (두 번째 사람)</p><div class="ask" style="margin-top:8px">${askFields("b", v.b || {})}</div></div>
          </div>
          <div class="btnrow"><button class="go" type="submit">궁합 보기</button></div>
        </form>
      </div>
      <div id="out"></div>
    </div>`;
  const form = $("#f", root);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const names = [...form.elements];
    const grab = (i) => {
      const pick = (n) => names.filter((x) => x.name === n)[i]?.value ?? "";
      const cal = pick("cal");
      return {
        date: pick("date"), time: pick("time") || null,
        lunar: cal === "lunar" || cal === "leap", leap: cal === "leap", cal,
        gender: (form.querySelector(`input[name="${i === 0 ? "a" : "b"}gender"]:checked`) || {}).value || null,
      };
    };
    const a = grab(0), b = grab(1);
    if (!a.date || !b.date) return;
    write({ pair: { a, b } });
    drawCompat($("#out", root), a, b);
  });
  if (v.a?.date && v.b?.date) drawCompat($("#out", root), v.a, v.b);
}

const abKo = (s) => s.replace(/\bA(?=[년월일시])/g, "가 ").replace(/\bB(?=[년월일시])/g, "나 ");

function mini(c, tag) {
  const names = ["년", "월", "일", "시"];
  const ps = c.pillars.map((p, i) => `<span style="display:inline-grid;justify-items:center;margin-right:9px">
      <b style="font-size:21px;font-weight:800;letter-spacing:-.03em">${p ? p.ganzhi : "□□"}</b>
      <small style="font-size:11px;color:var(--mute);font-weight:700">${names[i]}주</small></span>`).join("");
  return `<div class="card"><p class="who">${tag}</p>
    <p style="margin:6px 0 0">${ps}</p>
    <p class="hint">${esc(c.input.solarDate)} ${c.input.wallTime ? esc(c.input.wallTime) : "(시각 모름)"} · 일간 ${c.dayMaster.hanja}${c.dayMaster.ko}(${c.dayMaster.elementKo}) · ${c.pillars[0].zhi.animal}띠</p>
    <div class="bars" style="margin-top:10px">${[...S.WX].map((k, i) => {
      const max = Math.max(...Object.values(c.elements), 1);
      return `<div class="bar ${wxClass(k)}${c.elements[k] === 0 ? " zero" : ""}"><i><span class="dot"></span>${S.WX_KO[i]}</i>
        <span class="t"><span style="width:${Math.round((c.elements[k] / max) * 100)}%"></span></span><b>${c.elements[k]}</b></div>`;
    }).join("")}</div></div>`;
}

function drawCompat(out, a, b) {
  let r;
  try { r = S.compat(a, b); } catch (err) {
    out.innerHTML = `<div class="sec"><div class="err">${esc(err.message)}</div></div>`;
    return;
  }
  out.innerHTML = `
  <div class="sec">
    <h2>두 사람의 사주</h2>
    <div class="two">${mini(r.a, "가")}${mini(r.b, "나")}</div>
  </div>
  <div class="sec">
    <h2>맺는 것과 부딪히는 것</h2>
    <div class="score">
      <div class="hap"><b>${r.harmonyCount}</b><span>합 (끌림·협력)</span></div>
      <div class="chung"><b>${r.conflictCount}</b><span>충·형·해·파·원진</span></div>
    </div>
    <div class="chips" style="margin-top:14px">${r.relations.map((x) => `<span class="chip ${S.HARMONY_TYPES.has(x.type) ? "hap" : "chung"}">${esc(abKo(x.where))} ${esc(x.what)}</span>`).join("") || "<span class='chip'>두 사주 사이에 두드러지는 합·충 없음</span>"}</div>
  </div>
  <div class="sec">
    <h2>풀이</h2>
    <div class="read"><p>${esc(I.readCompat(r))}</p></div>
    <div class="note"><span class="ic">·</span><div>궁합은 두 사람이 어디서 잘 맞고 어디서 엇갈리기 쉬운지 보는 참고예요. 사람의 관계는 사주보다 서로 들이는 노력이 훨씬 커요.</div></div>
    ${[["가", r.a], ["나", r.b]].map(([t, c]) => c.warnings.filter((w) => S.warnLevel(w) === "warn")
      .map((w) => `<div class="note warn"><span class="ic">⚠</span><div><b>${t}:</b> ${esc(S.warnText(w))}</div></div>`).join("")).join("")}
    <div class="ai" id="ai"></div>
  </div>`;
  AI.mount($("#ai", out), { kind: "compat", compat: r });
}

// ------------------------------------------------------------------ 쪽 3: 오늘 · 띠
function viewToday(root) {
  const v = read().me || {};
  const yearOpts = Array.from({ length: 11 }, (_, i) => THIS_YEAR - 2 + i);
  root.innerHTML = `
    <div class="wrap">
      <div class="card">
        <h2 id="t-head">오늘 일진</h2>
        <div id="t-body" style="margin-top:12px"></div>
      </div>
      <div class="sec">
        <h2>띠별 운세 <small>그해 간지와 12띠의 관계</small></h2>
        <form class="ask" id="f">
          <div class="row">
            <div><label for="y">볼 해</label><select id="y" name="y">${yearOpts.map((y) => `<option value="${y}"${y === THIS_YEAR ? " selected" : ""}>${y}년</option>`).join("")}</select></div>
            <div><label for="bd">내 생년월일 <span style="font-weight:600">— 넣으면 내 띠를 짚어 줘요</span></label><input type="date" id="bd" name="bd" min="1900-01-01" max="2100-12-31" value="${esc(v.date || "")}"></div>
          </div>
        </form>
        <div id="ddi" style="margin-top:16px"></div>
      </div>
    </div>`;
  drawToday($("#t-body", root));
  const f = $("#f", root);
  const redraw = () => drawDdi($("#ddi", root), Number($("#y", root).value), $("#bd", root).value || null);
  f.addEventListener("change", redraw);
  f.addEventListener("submit", (e) => e.preventDefault());
  redraw();
}

function drawToday(box) {
  const t = S.todayPillars(S.kstToday());
  const lun = t.lunar;
  box.innerHTML = `
    <div class="today">
      <span class="big">${t.day}</span>
      <span class="sub">${t.dayKo}일 · ${t.animal}날</span>
    </div>
    <p class="hint" style="margin-top:10px">${esc(t.date)} (${S.weekdayKo(S.kstToday())}) · ${t.month} ${t.monthKo}월 · ${t.year} ${t.yearKo}년${lun ? ` · 음력 ${lun.year}.${lun.leap ? "윤" : ""}${String(lun.month).padStart(2, "0")}.${String(lun.day).padStart(2, "0")}` : ""}</p>
    ${t.termToday ? `<div class="note warn"><span class="ic">⚠</span><div>오늘 ${esc(t.termToday.kst.slice(11))}에 절기 <b>${esc(t.termToday.name)} ${t.termToday.hanja}</b>가 들어요. 그때부터 월주${t.termToday.name === "입춘" ? "와 해(띠)" : ""}가 바뀌어요.</div></div>` : ""}
    <p class="hint">일진은 그날의 간지예요. 사주와 맞춰 보려면 <a href="#/">사주 한 장</a>에서 내 사주를 먼저 뽑아 보세요.</p>`;
}

function drawDdi(box, year, birth) {
  let r, mine = null;
  try {
    r = S.ddiYear(year);
    if (birth) mine = S.ddiOfBirth({ date: birth });
  } catch (err) {
    box.innerHTML = `<div class="err">${esc(err.message)}</div>`;
    return;
  }
  const head = `<p class="lead" style="margin-bottom:12px">${year}년은 <b>${r.ganzhi} ${r.ko}</b>, ${r.animal}의 해예요. 이 해는 ${r.lichunKst ? `입춘 ${esc(r.lichunKst)}부터` : "입춘부터"}예요 — 1월 1일이나 설날이 아니에요.</p>`;
  let mineBox = "";
  if (mine) {
    const diff = [];
    if (mine.byJan1 !== mine.animal) diff.push(`1월 1일 기준이면 ${mine.byJan1}띠`);
    if (mine.bySeollal && mine.bySeollal !== mine.animal) diff.push(`설날 기준이면 ${mine.bySeollal}띠`);
    mineBox = `<div class="note"><span class="ic">·</span><div>내 띠는 <b>${mine.animal}띠</b>(${mine.zhi}, 년주 ${mine.yearPillar}, 입춘 기준)예요.
      ${diff.length ? `${esc(diff.join(", "))}로 볼 수도 있지만, 사주와 운세에서는 입춘 기준이 맞아요.` : ""}
      ${mine.lichunDay ? "⚠️ 입춘 날에 태어나서 태어난 시각에 따라 띠가 바뀔 수 있어요." : ""}</div></div>`;
  }
  const cards = r.rows.map((row) => {
    const isMine = mine && row.zhi === mine.zhi;
    return `<div${isMine ? ' class="mine"' : ""}>
      <h3>${row.animal}띠 <small>${row.zhi} ${row.ko}${isMine ? " · 내 띠" : ""}</small></h3>
      <p>${esc(I.readDdiRow(row, year))}</p>
      ${row.samjae ? `<span class="sj">삼재 · ${row.samjae}</span>` : ""}
    </div>`;
  }).join("");
  box.innerHTML = `${head}${mineBox}<div class="ddi">${cards}</div>
    ${I.DDI_FOOT.map((t) => `<div class="note"><span class="ic">·</span><div>${esc(t)}</div></div>`).join("")}`;
}

// ------------------------------------------------------------------ 쪽 4: 만세력 · 절기
function viewCalendar(root) {
  root.innerHTML = `
    <div class="wrap">
      <div class="card">
        <h2>양력 ↔ 음력</h2>
        <p>한국천문연구원 기준 음력이에요 (1900~2049년).</p>
        <form class="ask" id="cf" style="margin-top:16px">
          <div class="row">
            <div><label for="cd">날짜</label><input type="date" id="cd" name="cd" min="1900-01-01" max="2100-12-31"></div>
            <div><label for="cc">입력한 날짜가</label><select id="cc" name="cc">
              <option value="solar">양력이에요</option><option value="lunar">음력 평달이에요</option><option value="leap">음력 윤달이에요</option>
            </select></div>
          </div>
        </form>
        <div id="cout" style="margin-top:14px"></div>
      </div>
      <div class="sec">
        <h2>24절기 <small>그때의 한국 시계 시각</small></h2>
        <form class="ask" id="tf">
          <div class="row" style="grid-template-columns:minmax(140px,220px)">
            <div><label for="ty">해</label><input type="number" id="ty" name="ty" min="1899" max="2101" step="1" value="${THIS_YEAR}"></div>
          </div>
        </form>
        <div id="tout" style="margin-top:14px"></div>
      </div>
    </div>`;
  const cd = $("#cd", root);
  cd.value = S.isoDate(S.kstToday());
  const doConv = () => {
    const box = $("#cout", root);
    const kind = $("#cc", root).value;
    if (!cd.value) { box.innerHTML = ""; return; }
    try {
      const r = S.convert({ date: cd.value, lunar: kind !== "solar", leap: kind === "leap" });
      const t = S.todayPillars(r.ms);
      box.innerHTML = `<p style="font-size:19px;font-weight:800;letter-spacing:-.03em;margin:0">
        양력 ${esc(r.solar)} (${S.weekdayKo(r.ms)}) = 음력 ${r.lunar.year}.${r.lunar.leap ? "윤" : ""}${String(r.lunar.month).padStart(2, "0")}.${String(r.lunar.day).padStart(2, "0")}</p>
        <p class="hint">그날 일진 ${t.day} ${t.dayKo}일 · ${t.month} ${t.monthKo}월 · ${t.year} ${t.yearKo}년${t.termToday ? ` · 절기 ${esc(t.termToday.name)} ${esc(t.termToday.kst.slice(11))}` : ""}</p>`;
    } catch (err) { box.innerHTML = `<div class="err">${esc(err.message)}</div>`; }
  };
  $("#cf", root).addEventListener("submit", (e) => e.preventDefault());
  $("#cf", root).addEventListener("change", doConv);
  $("#cf", root).addEventListener("input", doConv);
  doConv();

  const ty = $("#ty", root);
  const doTerms = () => {
    const box = $("#tout", root);
    const y = Number(ty.value);
    if (!Number.isInteger(y)) { box.innerHTML = ""; return; }
    try {
      const rows = S.termsOfYear(y);
      box.innerHTML = `<div class="scroll"><table class="grid">
        <thead><tr><th>절기</th><th>시각</th><th>달이 바뀜</th></tr></thead>
        <tbody>${rows.map((t) => `<tr><td>${t.name} <span style="color:var(--mute)">${t.hanja}</span></td>
          <td class="n">${esc(t.kst)}</td><td>${t.startsMonth ? `${t.startsMonth}월로` : "—"}</td></tr>`).join("")}</tbody></table></div>
        <p class="hint">12절(소한·입춘·경칩…)에 사주의 달이 바뀌어요. 해(띠)는 입춘에 바뀌고요.</p>`;
    } catch (err) { box.innerHTML = `<div class="err">${esc(err.message)}</div>`; }
  };
  $("#tf", root).addEventListener("submit", (e) => e.preventDefault());
  $("#tf", root).addEventListener("input", doTerms);
  doTerms();
}

// ------------------------------------------------------------------ 길 찾기
const ROUTES = [
  ["#/", "사주 한 장", viewChart],
  ["#/compat", "궁합", viewCompat],
  ["#/today", "오늘 · 띠별 운세", viewToday],
  ["#/calendar", "만세력 · 절기", viewCalendar],
];

function route() {
  const h = location.hash || "#/";
  const hit = ROUTES.find(([p]) => p === h) || ROUTES[0];
  document.querySelectorAll("nav.tabs a").forEach((a) => {
    if (a.getAttribute("href") === hit[0]) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  document.title = `${hit[1]} — 만세력`;
  const root = $("#app");
  root.innerHTML = "";
  hit[2](root);
  scrollTo({ top: 0 });
}

async function boot() {
  initTheme();
  try {
    await S.load("./data/");
  } catch (e) {
    $("#app").innerHTML = `<div class="wrap"><div class="err">절기·음력 자료를 불러오지 못했어요. 새로 고쳐 주세요.</div></div>`;
    return;
  }
  addEventListener("hashchange", route);
  route();
}
boot();
