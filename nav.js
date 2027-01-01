/**
 * meiro.kr 공통 — 계정 단추와 아래 메뉴.
 *
 * 쓰는 법: 페이지에 <script type="module" src="/nav.js?v=1"></script> 를 넣으면
 *  - 로그인했을 때 화면 아래에 오늘 · 기록 · 돈 · 전체 메뉴가 붙는다.
 *    메뉴 높이는 --meiro-nav 에 담기므로, 아래에 붙는 것(저장 줄, + 단추)은 그만큼 올려 둔다.
 *  - <meiro-account></meiro-account> 자리에 지금 로그인한 계정이 나온다.
 *    (밝기를 따로 정하는 사이트는 no-theme 을 붙인다)
 *  - <meiro-sites></meiro-sites> 는 같은 묶음(기록, 돈)의 다른 사이트로 가는 글자 링크. 자리가 모자라면 모두 안 보인다.
 *  - <meiro-day date="2027-01-01"></meiro-day> 는 다른 사이트의 같은 날로 가는 링크.
 * 각 사이트의 css 와 섞이지 않게 shadow DOM 안에 그리고, 색은 그 사이트의 변수를 따른다.
 */
import { AUTH_KEY, esc, isDark, recall, remember, sharedClient, toggleTheme } from "./meiro.js?v=1";

const MENU = [
  { id: "today", name: "오늘", href: "/", icon: "M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z" },
  { id: "record", name: "기록", icon: "M6 3.5h12v17H6zM9 8h6M9 12h6M9 16h3", sites: [
    { path: "saytqtul", short: "일기장", name: "일기장", sub: "하루를 적는 곳" },
    { path: "note", short: "노트", name: "MEIRONOTE", sub: "글과 버전 기록" },
    { path: "library", short: "독서", name: "MEIROBOOK", sub: "읽은 책과 독서" },
  ] },
  { id: "money", name: "돈", icon: "M4 6l3.5 12L12 6l4.5 12L20 6M3 12h18", sites: [
    { path: "money", short: "가계부", name: "$TDL", sub: "가계부" },
    { path: "plan", short: "하루얼마", name: "하루얼마", sub: "오늘 쓸 수 있는 돈" },
    { path: "pay", short: "근무", name: "MEIROPAY", sub: "근무와 급여" },
  ] },
  { id: "all", name: "전체", href: "/#list", icon: "M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z" },
];
const here = location.pathname.split("/")[1] || "";
/** 날짜 하나를 바로 여는 주소. 일기장에서는 돈 이야기를 꺼내지 않으므로 가계부를 뺌 */
const DAYS = [
  { path: "saytqtul", name: "일기", to: (d) => `/saytqtul/#/calendar?date=${d}` },
  { path: "pay", name: "근무", to: (d) => `/pay/#/?day=${d}` },
  { path: "library", name: "독서", to: (d) => `/library/#/?d=${d}` },
  { path: "money", name: "가계부", to: (d) => `/money/#/list?d=${d}` },
].filter((s) => s.path !== here && !(here === "saytqtul" && s.path === "money"));

/* 사이트마다 이름이 다른 색 변수를 한 벌로 */
const VARS = `:host{--c-card:var(--card,#fff);--c-fg:var(--fg,var(--ink,#1d2230));--c-mute:var(--muted-fg,var(--muted,#6b7180));
  --c-line:var(--border,var(--line,#e3e5ec));--c-main:var(--primary,var(--g700,#2c3e5c));--c-on:var(--primary-fg,var(--on-accent,#fff));
  --c-soft:color-mix(in srgb,var(--c-main) 10%,transparent);font-family:inherit;color:var(--c-fg)}
*{box-sizing:border-box}button,a{font:inherit;color:inherit;text-decoration:none;-webkit-tap-highlight-color:transparent}
button{border:0;background:none;cursor:pointer}:focus-visible{outline:2px solid var(--c-main);outline-offset:2px}
.pop{position:absolute;background:var(--c-card);border:1px solid var(--c-line);border-radius:14px;box-shadow:0 12px 32px -12px rgba(0,0,0,.35);padding:6px;text-align:left}
/* 창은 사라지지 않고 흐려졌다 떠오름 */
.pop{transition:opacity .2s ease,transform .28s cubic-bezier(.2,.9,.25,1),visibility .2s}
.pop[hidden]{display:block;visibility:hidden;opacity:0;pointer-events:none}
.pop a,.pop button{transition:background-color .18s ease}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
.pop a,.pop button{display:flex;align-items:center;width:100%;min-height:44px;padding:0 12px;border-radius:9px;font-size:15px}
.pop a:hover,.pop button:hover{background:var(--c-soft)}`;

/* ---------- 지금 로그인한 사람 ---------- */
// 저장된 로그인 기록으로 바로 그리고(깜빡이지 않게), 연결되면 진짜 세션으로 다시 맞춘다
const nickKey = (id) => `meiro-nick-${id}`;
function stored() {
  try {
    const t = JSON.parse(recall(AUTH_KEY) || "null");
    return t?.refresh_token && t.user ? { id: t.user.id, email: t.user.email ?? "", nick: recall(nickKey(t.user.id)) || "" } : null;
  } catch { return null; }
}
let who = stored();
const drawers = new Set();
function setWho(next) {
  who = next;
  document.documentElement.classList.toggle("meiro-in", !!who);
  drawers.forEach((draw) => draw());
}
async function loadNick(sb) {
  const { id } = who;
  const { data } = await sb.from("profiles").select("nickname").eq("id", id).maybeSingle();
  if (who?.id !== id || !data || data.nickname === who.nick) return;
  remember(nickKey(id), data.nickname ?? "");
  setWho({ ...who, nick: data.nickname ?? "" });
}
function setUser(sb, user) {
  if (!user) { setWho(null); return; }
  setWho({ id: user.id, email: user.email ?? "", nick: who?.id === user.id ? who.nick : recall(nickKey(user.id)) || "" });
  loadNick(sb).catch(() => {});
}
async function watch() {
  const sb = await sharedClient();
  const { data } = await sb.auth.getSession();
  setUser(sb, data.session?.user);
  sb.auth.onAuthStateChange((event, session) => {
    // 이 안에서 바로 서버를 부르면 supabase-js 가 멈출 수 있어 한 박자 뒤에
    if (session?.user?.id !== who?.id || session?.user?.email !== who?.email) setTimeout(() => setUser(sb, session?.user), 0);
  });
  // 회원 관리에서 닉네임을 바꾸면 바로 따라감
  addEventListener("meiro-nick", () => { if (who) loadNick(sb).catch(() => {}); });
}

/* ---------- 계정 단추 ---------- */
class MeiroAccount extends HTMLElement {
  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this.draw = () => this.render();
    drawers.add(this.draw);
    this.close = (e) => { if (!e || (e.type === "keydown" ? e.key === "Escape" : !e.composedPath().includes(this))) this.open(false); };
    document.addEventListener("click", this.close);
    document.addEventListener("keydown", this.close);
    this.render();
  }
  disconnectedCallback() {
    drawers.delete(this.draw);
    document.removeEventListener("click", this.close);
    document.removeEventListener("keydown", this.close);
  }
  open(on) {
    const pop = this.shadowRoot.querySelector(".pop");
    if (!pop) return;
    pop.hidden = !on;
    this.shadowRoot.querySelector(".chip").setAttribute("aria-expanded", String(on));
  }
  render() {
    const root = this.shadowRoot, style = `<style>${VARS}
      :host{display:inline-block;position:relative;flex:none;font-size:14px;line-height:1.4}
      .chip{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:3px 12px 3px 4px;border:1px solid var(--c-line);border-radius:99px;background:var(--c-card);font-weight:600}
      .chip i{display:grid;place-items:center;width:30px;height:30px;border-radius:50%;background:var(--c-main);color:var(--c-on);font-style:normal;font-weight:700}
      .chip span{max-width:7.5em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.chip.in{padding:3px 16px;color:var(--c-main)}
      .pop{z-index:60;top:calc(100% + 6px);right:0;width:max-content;min-width:210px;max-width:min(300px,calc(100vw - 32px));transform-origin:top right}.pop[hidden]{transform:translateY(-6px) scale(.97)}
      .chip{transition:background-color .18s ease}.chip:hover{background:color-mix(in srgb,var(--c-main) 6%,var(--c-card))}
      .me{margin:0;padding:8px 12px 10px;border-bottom:1px solid var(--c-line);margin-bottom:4px}.me b{display:block;font-size:16px}.me small{display:block;font-size:13px;color:var(--c-mute);overflow-wrap:anywhere}
    </style>`;
    if (!who) {
      root.innerHTML = `${style}<a class="chip in" href="${here ? "/saytqtul/#/auth" : "#list-lock"}">로그인</a>`;
      return;
    }
    const name = who.nick || who.email.split("@")[0] || "회원";
    root.innerHTML = `${style}<button class="chip" type="button" aria-expanded="false" aria-label="${esc(name)} 계정 메뉴"><i aria-hidden="true">${esc([...name][0].toUpperCase())}</i><span>${esc(name)}</span></button>
      <div class="pop" hidden><p class="me"><b>${esc(name)}</b><small>${esc(who.email)}</small></p>
        ${here === "account" ? "" : '<a href="/account/">회원 관리</a>'}
        ${this.hasAttribute("no-theme") ? "" : `<button type="button" data-do="theme">${isDark() ? "밝은" : "어두운"} 화면으로</button>`}
        <button type="button" data-do="out">로그아웃</button></div>`;
    root.querySelector(".chip").onclick = () => this.open(root.querySelector(".pop").hidden);
    root.querySelector('[data-do="theme"]')?.addEventListener("click", () => { toggleTheme(); this.render(); });
    root.querySelector('[data-do="out"]').onclick = async (e) => {
      e.target.disabled = true;
      const sb = await sharedClient();
      await sb.auth.signOut();
      location.assign("/"); // 어느 사이트에서 나가든 처음 화면으로
    };
  }
}

/* ---------- 글자 링크 줄: 같은 묶음의 사이트, 같은 날의 다른 기록 ---------- */
class MeiroSites extends HTMLElement {
  connectedCallback() {
    const group = MENU.find((m) => m.sites?.some((s) => s.path === here));
    if (this.shadowRoot || !group) return;
    this.attachShadow({ mode: "open" }).innerHTML = `<style>${VARS}
      :host{flex:1 1 0;min-width:0;height:40px;overflow:hidden}
      nav{display:flex;width:max-content}a{display:inline-flex;align-items:center;height:40px;padding:0 7px;font-size:14px;font-weight:600;color:var(--c-mute);white-space:nowrap}a:hover{color:var(--c-main)}
    </style><nav aria-label="${group.name} 사이트">${group.sites.filter((s) => s.path !== here).map((s) => `<a href="/${s.path}/">${s.short}</a>`).join("")}</nav>`;
    // 다 들어갈 때만 보임 (일부만 보이면 헷갈림). 좁은 화면에서는 아래 메뉴로 감
    const nav = this.shadowRoot.querySelector("nav");
    new ResizeObserver(() => { nav.style.visibility = nav.offsetWidth <= this.clientWidth ? "" : "hidden"; }).observe(this);
  }
}
class MeiroDay extends HTMLElement {
  connectedCallback() {
    const day = this.getAttribute("date");
    if (this.shadowRoot || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    this.attachShadow({ mode: "open" }).innerHTML = `<style>${VARS}
      :host{display:inline-block;font-size:13px;line-height:1.4}nav{display:flex;flex-wrap:wrap;align-items:center;gap:0 2px;color:var(--c-mute)}
      a{display:inline-flex;align-items:center;min-height:32px;padding:0 7px;font-weight:600;color:var(--c-main)}a:hover{text-decoration:underline}
    </style><nav aria-label="같은 날의 다른 기록">이날 ${DAYS.map((s) => `<a href="${s.to(day)}">${s.name}</a>`).join("")}</nav>`;
  }
}

/* ---------- 아래 메뉴 ---------- */
function bottomNav() {
  const page = document.createElement("style");
  page.textContent = `:root.meiro-in{--meiro-nav:calc(58px + env(safe-area-inset-bottom,0px))}
    :root.meiro-in body{padding-bottom:var(--meiro-nav)}:root:not(.meiro-in) :is(meiro-nav,meiro-day){display:none}:root:not(.meiro-in) meiro-sites{visibility:hidden}
    /* 사이트마다 같은 부드러운 움직임 */
    :where(.btn){transition:background-color .2s ease,border-color .2s ease,color .2s ease,transform .15s ease}:where(.btn:active){transform:scale(.97)}
    :where(dialog[open]){animation:meiro-pop .24s cubic-bezier(.2,.9,.25,1)}:where(dialog[open])::backdrop{animation:meiro-fade .24s ease}
    @keyframes meiro-pop{from{opacity:0;transform:translateY(10px) scale(.98)}}@keyframes meiro-fade{from{opacity:0}}
    @media (prefers-reduced-motion:reduce){dialog[open],dialog[open]::backdrop{animation:none}}
    @media print{meiro-nav,meiro-account,meiro-sites,meiro-day{display:none}}`;
  document.head.append(page);
  const bar = document.createElement("meiro-nav");
  const root = bar.attachShadow({ mode: "open" });
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  /** 지금 자리. 첫 화면은 목록(#list)으로 내려갔으면 '전체' */
  const current = () => MENU.findIndex((m) => (m.sites ? m.sites.some((s) => s.path === here) : !here && m.id === (location.hash === "#list" ? "all" : "today")));
  root.innerHTML = `<style>${VARS}
      :host{position:fixed;z-index:40;inset:auto 0 0;background:var(--c-card);border-top:1px solid var(--c-line);padding-bottom:env(safe-area-inset-bottom,0px)}
      nav{display:flex;max-width:560px;height:57px;margin:0 auto}.it{position:relative;flex:1}nav{position:relative}
      .pill{position:absolute;top:5px;left:0;width:25%;height:47px;pointer-events:none;transition:transform .42s cubic-bezier(.3,1.25,.4,1),opacity .25s ease}
      .pill::before{content:"";display:block;width:76px;max-width:calc(100% - 8px);height:100%;margin:0 auto;border-radius:16px;background:var(--c-soft)}
      .it>a,.it>button{transition:color .25s ease,transform .15s ease}.it>a:active,.it>button:active{transform:scale(.94)}
      .it>a,.it>button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;width:100%;height:100%;padding:0;font-size:12px;font-weight:600;color:var(--c-mute);border-radius:16px}
      .it svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round}
      .it>.on{color:var(--c-main)}
      .pop{bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);transform-origin:bottom;width:190px}.pop[hidden]{transform:translate(-50%,8px) scale(.97)}
      .pop a{flex-direction:column;align-items:flex-start;justify-content:center;min-height:52px;line-height:1.35;font-weight:600}.pop small{font-size:12px;font-weight:400;color:var(--c-mute)}
      .pop a[aria-current]{background:var(--c-soft);color:var(--c-main)}
    </style><nav aria-label="MEIRO 메뉴"><span class="pill" aria-hidden="true"></span>${MENU.map((m, i) => `<div class="it" data-i="${i}">${m.sites
      ? `<button type="button" aria-expanded="false" aria-controls="p-${m.id}">${svg(m.icon)}${m.name}</button>
        <div class="pop" id="p-${m.id}" hidden>${m.sites.map((s) => `<a href="/${s.path}/" ${s.path === here ? 'aria-current="page"' : ""}>${s.name}<small>${s.sub}</small></a>`).join("")}</div>`
      : `<a href="${m.href}">${svg(m.icon)}${m.name}</a>`}</div>`).join("")}</nav>`;
  const pill = root.querySelector(".pill"), tops = [...root.querySelectorAll(".it > a, .it > button")];
  /** 둥근 사각형을 i번째로 옮김. -1 이면 감춤 */
  const light = (i) => {
    if (i >= 0) pill.style.transform = `translateX(${i * 100}%)`;
    pill.style.opacity = i >= 0 ? 1 : 0;
    tops.forEach((b, n) => b.classList.toggle("on", n === i));
  };
  const settle = () => {
    const now = current();
    light(now);
    tops.forEach((b, n) => (b.tagName === "A" && n === now ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
    try { sessionStorage.setItem("meiro-nav-at", now); } catch { /* 움직임만 없어짐 */ }
  };
  const show = (btn) => {
    let opened = -1;
    root.querySelectorAll("button").forEach((b) => {
      const open = b === btn && b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", String(open));
      b.nextElementSibling.hidden = !open;
      if (open) opened = tops.indexOf(b);
    });
    light(opened >= 0 ? opened : current());
  };
  root.addEventListener("click", (e) => {
    const link = e.target.closest("a"), i = Number(e.target.closest(".it")?.dataset.i ?? -1);
    if (!link) { show(e.target.closest("button")); return; }
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    show(null);
    light(i);
    if (here || MENU[i].sites) return;
    // 첫 화면 안에서는 새로 열지 않고 부드럽게 오르내림
    e.preventDefault();
    history.replaceState(null, "", MENU[i].href);
    settle();
    const smooth = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    if (MENU[i].id === "all") document.getElementById("list")?.scrollIntoView({ behavior: smooth }); else scrollTo({ top: 0, behavior: smooth });
  });
  document.addEventListener("click", (e) => { if (!e.composedPath().includes(bar)) show(null); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") show(null); });
  addEventListener("hashchange", () => { if (!here) settle(); });
  addEventListener("pageshow", (e) => { if (e.persisted) { show(null); settle(); } }); // 뒤로 가기로 돌아왔을 때
  // 앞 사이트에서 켜져 있던 자리에서 미끄러져 옴
  let was = null;
  try { was = sessionStorage.getItem("meiro-nav-at"); } catch { /* 없음 */ }
  document.body.append(bar);
  light(was === null ? current() : Number(was));
  pill.getBoundingClientRect(); // 처음 자리를 먼저 그려 둬야 움직임이 보임
  requestAnimationFrame(settle);
}

bottomNav();
setWho(who);
customElements.define("meiro-account", MeiroAccount);
customElements.define("meiro-sites", MeiroSites);
customElements.define("meiro-day", MeiroDay);
watch().catch(() => {}); // 연결하지 못하면 저장된 기록대로 둠
