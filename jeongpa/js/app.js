import { NODES, ROWS, EDGES, SOFT, SOURCES, CAVEAT } from "./data.js?v=1";

const app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const byId = (id) => NODES.find((n) => n.id === id);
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
  return `<a class="node" href="#/${n.id}" style="--c:${colorOf(n)}">
    <h3>${esc(n.name)}${n.hanja ? `<small>${esc(n.hanja)}</small>` : ""}</h3>
    <p class="sub">${esc(n.sub)} · ${esc(n.when)}</p>
    <p class="one">${esc(n.one)}</p>
    <p class="go">자세히 →</p>
  </a>`;
}

/**
 * 윗줄에서 아랫줄로 내려가는 선. i는 아랫줄의 번호.
 * 이어지는 흐름은 바로 윗줄에서 내려오고, 자료에 따라 갈리는 흐름(점선)은
 * 줄을 건너뛰기도 해서 지나가는 줄마다 토막으로 나눠 그린다.
 */
function linkSVG(i) {
  const x = (col) => (col === 0.5 ? 50 : col === 0 ? 25 : 75);
  const seg = [];
  for (const [a, b] of EDGES) {
    const na = byId(a), nb = byId(b);
    if (!na || !nb || na.row !== i - 1 || nb.row !== i) continue;
    seg.push(`<path d="M ${x(na.col)} 0 C ${x(na.col)} 18, ${x(nb.col)} 12, ${x(nb.col)} 30" />`);
  }
  for (const [a, b] of SOFT) {
    const na = byId(a), nb = byId(b);
    if (!na || !nb || i <= na.row || i > nb.row) continue;
    const span = nb.row - na.row;
    const at = (t) => x(na.col) + (x(nb.col) - x(na.col)) * t;
    const y0 = at((i - 1 - na.row) / span), y1 = at((i - na.row) / span);
    seg.push(`<path class="soft" d="M ${y0} 0 C ${y0} 18, ${y1} 12, ${y1} 30" />`);
  }
  if (!seg.length) return "";
  return `<div class="linkbox" aria-hidden="true"><svg viewBox="0 0 100 30" preserveAspectRatio="none">${seg.join("")}</svg></div>`;
}

function viewTree() {
  const bands = ROWS.map((r, i) => {
    const here = NODES.filter((n) => n.row === i);
    const one = here.length === 1;
    return `${i ? linkSVG(i) : ""}
      <section class="band">
        <div class="bandhead"><b>${esc(r.year)}</b><span>${esc(r.note)}</span></div>
        <div class="row ${one ? "one" : ""}">${here.map(nodeCard).join("")}</div>
      </section>`;
  }).join("");

  app.innerHTML = `
    <header class="hero wrap">
      <h1>학생운동 정파 계보</h1>
      <p>무림과 학림에서 갈라져 MC·MT를 거쳐 자민투와 민민투로, 다시 NL과 PD로 이어지는 1980년대 한국 학생운동의 갈래입니다. 정파를 누르면 주요 주장과 노선, 성립과 소멸, 그 정파의 특징을 읽을 수 있습니다.</p>
      <p class="legend">
        <span><i class="mc"></i>무림 — MC 쪽</span>
        <span><i class="mt"></i>학림 — MT 쪽</span>
        <span><i></i>이어지는 흐름</span>
        <span><i class="soft"></i>자료에 따라 갈리는 흐름</span>
      </p>
    </header>
    <div class="tree wrap">${bands}</div>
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

      <nav class="near" aria-label="앞뒤 정파">
        ${prev ? `<a href="#/${prev.id}"><small>← 앞</small><b>${esc(prev.name)}</b></a>` : "<span></span>"}
        ${next ? `<a class="next" href="#/${next.id}"><small>뒤 →</small><b>${esc(next.name)}</b></a>` : ""}
      </nav>
    </article>`;
  document.title = `${n.name} — 학생운동 정파 계보`;
}

/* ---------- 길 찾기 ---------- */
function route() {
  const id = location.hash.replace(/^#\/?/, "").trim();
  const n = id && byId(id);
  if (n) viewDetail(n); else viewTree();
  scrollTo({ top: 0, behavior: "instant" in document.documentElement.style ? "instant" : "auto" });
}
addEventListener("hashchange", route);
route();
