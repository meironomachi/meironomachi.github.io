import { NODES, ROWS, EDGES, SOFT, SOURCES, CAVEAT, REGIONS } from "./data.js?v=3";

const app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const byId = (id) => NODES.find((n) => n.id === id);
const byRegion = (id) => REGIONS.find((r) => r.id === id);
const colorOf = (n) => `var(--${n.side === "both" ? "both" : n.side})`;

/* 테마 (meiro.kr 공통 키를 같이 씀) */
(() => {
  const btn = document.getElementById("theme");
  btn.onclick = () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    try { localStorage.setItem("meiro-theme", root.dataset.theme); } catch (e) {}
  };
})();

/* ---------- 계보도 ---------- */
function nodeCard(n) {
  return `<a class="node" href="#/${n.id}" style="--c:${colorOf(n)};grid-column:${n.col + 1}">
    <span class="tag">${esc(n.tag)}</span>
    <h3>${esc(n.name)}${n.hanja ? `<small>${esc(n.hanja)}</small>` : ""}</h3>
    <p class="sub">${esc(n.sub)}</p>
    <p class="when">${esc(n.when)}</p>
    <p class="one">${esc(n.one)}</p>
    <p class="go">자세히 →</p>
  </a>`;
}

/** 그 줄에서 col 칸의 가로 위치(%) */
const xAt = (row, col) => ((col + 0.5) / ROWS[row].cols) * 100;

/**
 * 윗줄에서 아랫줄로 내려가는 선. i는 아랫줄의 번호.
 * 줄을 건너뛰는 선은 지나가는 줄마다 토막으로 나눠 그린다.
 */
function linkSVG(i) {
  const seg = [];
  const draw = (pairs, cls) => {
    for (const [a, b] of pairs) {
      const na = byId(a), nb = byId(b);
      if (!na || !nb || i <= na.row || i > nb.row) continue;
      const x0 = xAt(na.row, na.col), x1 = xAt(nb.row, nb.col), span = nb.row - na.row;
      const at = (t) => x0 + (x1 - x0) * t;
      const u = at((i - 1 - na.row) / span), v = at((i - na.row) / span);
      seg.push(`<path class="${cls}" d="M ${u} 0 C ${u} 18, ${v} 12, ${v} 30" />`);
    }
  };
  draw(EDGES, "");
  draw(SOFT, "soft");
  if (!seg.length) return "";
  return `<div class="linkbox" aria-hidden="true"><svg viewBox="0 0 100 30" preserveAspectRatio="none">${seg.join("")}</svg></div>`;
}

function viewTree() {
  const bands = ROWS.map((r, i) => {
    const here = NODES.filter((n) => n.row === i);
    return `${i ? linkSVG(i) : ""}
      <section class="band">
        <div class="bandhead"><b>${esc(r.year)}</b><span>${esc(r.note)}</span></div>
        <div class="row" style="--cols:${r.cols}">${here.map(nodeCard).join("")}</div>
      </section>`;
  }).join("");

  app.innerHTML = `
    <header class="hero wrap">
      <h1>학생운동 정파 계보</h1>
      <p>무림과 학림에서 갈라져 MC·MT를 거쳐 자민투와 민민투로, 다시 NL과 CA·PD의 여러 갈래로 뻗어 나가 민주노동당과 통합진보당까지 이어진 1980–2010년대 한국 변혁운동의 계보입니다. 정파를 누르면 주요 주장과 노선, 성립과 소멸, 그 정파의 특징을 읽을 수 있습니다.</p>
      <p class="legend">
        <span><i class="mc"></i>무림 — MC — NL 쪽</span>
        <span><i class="mt"></i>학림 — MT — CA·PD 쪽</span>
        <span><i></i>이어지는 흐름</span>
        <span><i class="soft"></i>자료에 따라 갈리거나 진영 차원에서만 이어지는 흐름</span>
      </p>
      <p class="hint">칸이 좁으면 계보도를 옆으로 밀어서 볼 수 있어요.</p>
    </header>
    <div class="wrap"><div class="treescroll"><div class="tree">${bands}</div></div></div>
    <div class="wrap">
      <div class="note">
        <h2>이 계보도를 읽을 때</h2>
        <ul>${CAVEAT.map((c) => `<li>${c}</li>`).join("")}</ul>
      </div>
      <div class="note">
        <h2>읽은 자료</h2>
        <ul class="srcs">${SOURCES.map((s) => `<li><a href="${esc(s.u)}" target="_blank" rel="noopener">${esc(s.t)}</a></li>`).join("")}</ul>
      </div>
    </div>`;
  document.title = "학생운동 정파 계보 — MEIRO";
}

/* ---------- 세부 쪽 ---------- */
const list = (arr) => `<ul>${arr.map((x) => `<li>${x}</li>`).join("")}</ul>`;

function viewDetail(n) {
  const i = NODES.indexOf(n);
  const prev = NODES[i - 1], next = NODES[i + 1];
  app.innerHTML = `
    <article class="detail wrap" style="--c:${colorOf(n)}">
      <p class="back"><a class="btn sm" href="#/">← 계보도로</a></p>
      <div class="dhead">
        <span class="tag">${esc(n.tag)}</span>
        <h1>${esc(n.name)}${n.hanja ? `<small>${esc(n.hanja)}</small>` : ""}</h1>
        <p class="sub">${esc(n.sub)}</p>
        <p class="when">${esc(n.when)}</p>
        <p class="one">${esc(n.one)}</p>
      </div>

      <section class="sec"><h2>주요 주장</h2>${list(n.claims)}</section>
      <section class="sec"><h2>노선</h2>${list(n.line)}</section>
      <section class="sec"><h2>성립과 소멸</h2>
        <h3>성립 과정</h3>${list(n.birth)}
        <h3>소멸 이후</h3>${list(n.death)}
      </section>
      <section class="sec"><h2>정파의 특징</h2>${list(n.traits)}</section>
      ${n.regions ? regionGrid() : ""}

      <nav class="near" aria-label="앞뒤 정파">
        ${prev ? `<a href="#/${prev.id}"><small>← 앞</small><b>${esc(prev.name)}</b></a>` : "<span></span>"}
        ${next ? `<a class="next" href="#/${next.id}"><small>뒤 →</small><b>${esc(next.name)}</b></a>` : ""}
      </nav>
    </article>`;
  document.title = `${n.name} — 학생운동 정파 계보`;
}

/* ---------- 지역연합 ---------- */
function regionGrid() {
  return `<section class="sec regions"><h2>지역연합 하나하나</h2>
    <p class="lead">자료에 이름이 나오는 ${REGIONS.length}곳입니다. 목록도 표기도 자료마다 달라서, 나온 이름을 모두 실었습니다. 누르면 각각을 읽을 수 있습니다.</p>
    <div class="rgrid">${REGIONS.map((r) => `<a class="rcard ${r.weight === "big" ? "big" : ""}" href="#/r/${r.id}">
      <b>${esc(r.name)}</b>
      <span class="area">${esc(r.area)}</span>
      <span class="one">${esc(r.one)}</span>
    </a>`).join("")}</div>
  </section>`;
}

function viewRegion(r) {
  const i = REGIONS.indexOf(r);
  const prev = REGIONS[i - 1], next = REGIONS[i + 1];
  app.innerHTML = `
    <article class="detail wrap" style="--c:var(--mc)">
      <p class="back"><a class="btn sm" href="#/jeonguk">← 전국연합으로</a> <a class="btn sm" href="#/">계보도</a></p>
      <div class="dhead">
        <span class="tag">전국연합 지역연합</span>
        <h1>${esc(r.name)}</h1>
        <p class="sub">${esc(r.area)}</p>
        <p class="when">${esc(r.when)}</p>
        <p class="one">${esc(r.one)}</p>
      </div>
      <section class="sec"><h2>뿌리와 기반</h2>${list(r.base)}</section>
      <section class="sec"><h2>그 뒤 어디로</h2>${list(r.after)}</section>
      ${r.note ? `<section class="sec"><h2>눈여겨볼 것</h2>${list(r.note)}</section>` : ""}
      <nav class="near" aria-label="앞뒤 지역연합">
        ${prev ? `<a href="#/r/${prev.id}"><small>← 앞</small><b>${esc(prev.name)}</b></a>` : "<span></span>"}
        ${next ? `<a class="next" href="#/r/${next.id}"><small>뒤 →</small><b>${esc(next.name)}</b></a>` : ""}
      </nav>
    </article>`;
  document.title = `${r.name} — 학생운동 정파 계보`;
}

/* ---------- 길 찾기 ---------- */
function route() {
  const id = location.hash.replace(/^#\/?/, "").trim();
  if (id.startsWith("r/")) {
    const r = byRegion(id.slice(2));
    if (r) { viewRegion(r); scrollTo({ top: 0 }); return; }
  }
  const n = id && byId(id);
  if (n) viewDetail(n); else viewTree();
  scrollTo({ top: 0, behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
}
addEventListener("hashchange", route);
route();
