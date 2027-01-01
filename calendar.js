// meiro.kr 첫 화면 시계 아래의 구글 캘린더 일정. 주소 저장과 iCal 읽기는 Supabase 함수 'calendar' 가 함 (saytqtul/supabase/functions/calendar)
import { esc, client, signedIn } from "./meiro.js?v=1";

const box = document.getElementById("cal");
const KST = 9 * 3600000, DAY = 86400000, SHOW = 3;
const dayNo = (ms) => Math.floor((ms + KST) / DAY);
const pad = (n) => String(n).padStart(2, "0");
const hm = (ms) => { const d = new Date(ms + KST); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
let feeds = [], events = [], open = false, loadedAt = 0, seq = 0;

/** 아이콘 단추. 이름은 화면 읽기와 길게 눌렀을 때 나옴 */
const icon = (act, name, d, attr = "", text = "") => `<button type="button" class="cal-i" data-${act} aria-label="${name}" title="${name}" ${attr}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${text}</button>`;
const tools = () => icon("again", "일정 새로고침", "M20 11a8 8 0 1 0-2.3 6.7M20 4.5V11h-6.5")
  + icon("set", "캘린더 설정", "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-2.8 1.2v.1a2 2 0 1 1-4 0V21a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.9l.1-.1A1.7 1.7 0 0 0 3.100 14H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.200-2.900l-.1-.1a2 2 0 1 1 2.900-2.800l.1.100A1.700 1.700 0 0 0 10 3.100V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 2.900 1.200l.1-.1a2 2 0 1 1 2.800 2.900l-.1.1a1.700 1.700 0 0 0 1.200 2.800h.1a2 2 0 1 1 0 4H21a1.700 1.700 0 0 0-1.600 1Z");

async function call(body) {
  const sb = window.__TODAY_TEST_CLIENT__ ?? await client();
  const { data, error } = await sb.functions.invoke("calendar", { body });
  if (error) throw new Error("일정을 불러오지 못했습니다.");
  if (data.error) throw new Error(data.error);
  feeds = data.feeds;
  events = data.events.map((e) => ({ ...e, s: Date.parse(e.allDay ? `${e.start}T00:00:00+09:00` : e.start), e: Date.parse(e.allDay ? `${e.end}T00:00:00+09:00` : e.end) }));
  loadedAt = Date.now();
  return data;
}

/** 09:30 · 하루 종일 · ~10:00 (어제부터 이어져 오늘 끝남) */
function when(e, now) {
  if (!e.allDay && dayNo(e.s) === dayNo(now)) return hm(e.s);
  return !e.allDay && dayNo(e.e) === dayNo(now) ? `~${hm(e.e)}` : "하루 종일";
}

function draw(miss = false) {
  const now = Date.now();
  const rest = events.filter((e) => Math.max(e.e, e.s + 60000) > now && dayNo(e.s) <= dayNo(now)) // 오늘 것 가운데 안 끝난 것
    .sort((a, b) => b.allDay - a.allDay || a.s - b.s);
  const bad = feeds.filter((f) => f.error);
  if (!feeds.length) { box.innerHTML = '<button type="button" class="cal-b" data-set>구글 캘린더 연결</button>'; return; }
  const some = open ? rest : rest.slice(0, SHOW), more = rest.length - SHOW;
  box.innerHTML = `${some.length ? `<ul>${some.map((e) => `<li><span>${when(e, now)}</span><b${e.where ? ` title="${esc(e.where)}"` : ""}>${esc(e.title)}</b></li>`).join("")}</ul>` : bad.length === feeds.length ? "" : `<p>${events.length ? "오늘 남은 일정이 없습니다" : "오늘 일정이 없습니다"}</p>`}
    ${bad.length ? `<p>${esc(bad.map((f) => f.name).join(", "))} 일정을 불러오지 못했습니다</p>` : ""}
    ${miss ? "<p>새로 받지 못했습니다. 잠시 뒤 다시 눌러 주십시오</p>" : ""}
    <div class="cal-f">${more > 0 ? icon("more", open ? "접기" : `${more}개 더 보기`, open ? "M5 12h14" : "M12 5v14M5 12h14", `aria-expanded="${open}"`, open ? "" : more) : ""}${tools()}</div>`;
}

async function load(byHand = false) {
  const my = ++seq, turn = box.querySelector("[data-again]");
  if (byHand) { turn.classList.add("on"); turn.setAttribute("aria-busy", "true"); }
  const spin = byHand && new Promise((r) => setTimeout(r, 600)); // 눌린 것이 보이게 한 바퀴는 돎
  let err = null;
  try { await call({}); } catch (e) { err = e; }
  await spin;
  if (my !== seq) return turn?.classList.remove("on");
  if (!err) draw();
  else if (!loadedAt) box.innerHTML = `<p>${esc(err.message)}</p><div class="cal-f">${tools()}</div>`;
  else if (byHand) draw(true);
  if (byHand) box.querySelector("[data-again]")?.focus({ preventScroll: true });
}

/* ---------- 연결 창 ---------- */
let dlg;
function settings() {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "cal-d"; dlg.setAttribute("aria-labelledby", "cal-t");
    dlg.innerHTML = `<h2 id="cal-t">구글 캘린더</h2><ul class="cal-list"></ul>
      <form><label for="cal-url">비공개 주소(iCal 형식) — 여러 개면 한 줄에 하나씩</label>
        <textarea id="cal-url" rows="4" wrap="off" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" required></textarea>
        <p class="cal-m" role="status"></p>
        <details><summary>주소 찾는 법</summary><ol><li>컴퓨터의 브라우저에서 <a href="https://calendar.google.com/calendar/r/settings" target="_blank" rel="noopener">구글 캘린더 설정</a>을 엽니다.</li><li>왼쪽 '내 캘린더의 설정'에서 캘린더를 고릅니다.</li><li>'캘린더 통합'의 'iCal 형식의 비공개 주소'를 복사합니다.</li><li>다른 캘린더도 같은 방법으로 복사해 줄을 바꿔 붙여넣습니다.</li></ol>
        <p>이 주소를 아는 사람은 일정을 볼 수 있으니 다른 곳에 알리지 마십시오. 여기서는 본인 계정에만 저장하고 화면에 다시 보여 주지 않습니다.</p></details>
        <div class="cal-a"><button type="button" class="cal-x">닫기</button><button type="submit" class="cal-s">연결</button></div></form>`;
    document.body.append(dlg);
    const msg = dlg.querySelector(".cal-m"), input = dlg.querySelector("textarea"), btn = dlg.querySelector(".cal-s");
    const run = async (body, done) => {
      seq++; btn.disabled = true; msg.textContent = "확인하는 중…";
      try {
        const { added, notes = [] } = await call(body), save = body.action === "save";
        msg.textContent = save ? [added ? `${added}개를 연결했습니다.` : "", ...notes].filter(Boolean).join("\n") : done;
        if (save) input.value = body.urls.filter((_, i) => notes.some((n) => n.startsWith(`${i + 1}번째: `) && !n.includes("이미"))).join("\n"); // 안 된 주소만 남겨 고칠 수 있게
        list(); draw();
      }
      catch (e) { msg.textContent = e.message; }
      btn.disabled = false;
    };
    dlg.querySelector("form").onsubmit = (e) => { e.preventDefault(); run({ action: "save", urls: input.value.split(/[\s,]+/).filter(Boolean) }); };
    dlg.querySelector(".cal-x").onclick = () => dlg.close();
    dlg.onclick = (e) => {
      if (e.target === dlg) dlg.close();
      const id = e.target.dataset?.del, f = feeds.find((x) => x.id === id);
      if (f && confirm(`'${f.name}' 연결을 끊을까요? 구글의 일정은 지워지지 않습니다.`)) run({ action: "remove", id }, "연결을 끊었습니다.");
    };
  }
  dlg.querySelector(".cal-m").textContent = "";
  list(); dlg.showModal();
}
function list() {
  dlg.querySelector(".cal-list").innerHTML = feeds.map((f) => `<li><span>${esc(f.name)}${f.error ? `<small>${esc(f.error)}</small>` : ""}</span><button type="button" data-del="${esc(f.id)}" aria-label="${esc(f.name)} 연결 끊기">끊기</button></li>`).join("");
}

if (box && signedIn()) {
  box.hidden = false;
  box.onclick = (e) => {
    if (e.target.closest("[data-set]")) settings();
    else if (e.target.closest("[data-again]")) { if (!e.target.closest(".on")) load(true); }
    else if (e.target.closest("[data-more]")) { open = !open; draw(); box.querySelector("[data-more]").focus(); }
  };
  load();
  setInterval(() => { if (!loadedAt || document.hidden) return; if (dayNo(loadedAt) !== dayNo(Date.now())) load(); else draw(); }, 60000); // 끝난 일정은 빠지고, 자정이 지나면 새로 받음
  document.addEventListener("visibilitychange", () => { if (!document.hidden && (Date.now() - loadedAt > 5 * 60000 || dayNo(loadedAt) !== dayNo(Date.now()))) load(); });
}
