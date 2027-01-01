// 글쓰기 도구: 굵게·기울임·밑줄·취소선, 글자 크기, 배치, 목록·인용·구분선, 형광펜·글씨 색, 각주.
// 저장·표시 전에 허용한 서식만 남김. 일기장·노트·책장이 같은 파일을 씀(맨 위 import 줄만 다름)
import { RICH_MARK, isRich, plainText } from "./library.js?v=202701011157";

export const HIGHLIGHTS = [
  { name: "노랑", value: "rgba(255, 212, 0, 0.45)" },
  { name: "초록", value: "rgba(64, 192, 87, 0.35)" },
  { name: "분홍", value: "rgba(240, 101, 149, 0.35)" },
  { name: "하늘", value: "rgba(77, 171, 247, 0.35)" },
];
export const COLORS = [
  { name: "빨강", value: "#e03131" },
  { name: "주황", value: "#f08c00" },
  { name: "초록", value: "#2f9e44" },
  { name: "파랑", value: "#1c7ed6" },
  { name: "보라", value: "#9c36b5" },
  { name: "회색", value: "#868e96" },
];
// execCommand("fontSize")의 번호와 그때 들어가는 css 값
const SIZES = [
  { name: "작게", cmd: "2", css: "small" },
  { name: "보통", cmd: "3", css: "medium" },
  { name: "크게", cmd: "4", css: "large" },
  { name: "더 크게", cmd: "5", css: "x-large" },
];
const ALIGNS = [
  { name: "왼쪽", cmd: "justifyLeft", css: "left" },
  { name: "가운데", cmd: "justifyCenter", css: "center" },
  { name: "오른쪽", cmd: "justifyRight", css: "right" },
  { name: "양쪽", cmd: "justifyFull", css: "justify" },
];

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SAFE_COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(,\s*[\d.]+\s*)?\))$/i;
const TAGS = { B: "b", STRONG: "b", I: "i", EM: "i", U: "u", INS: "u", S: "s", STRIKE: "s", DEL: "s", MARK: "mark",
  DIV: "div", P: "div", H1: "div", H2: "div", H3: "div", UL: "ul", OL: "ol", LI: "li", BLOCKQUOTE: "blockquote" };
const ALIGNED = ["div", "li", "blockquote"];
const BLOCKS = ["DIV", "UL", "OL", "BLOCKQUOTE", "HR"];
const NOTE_MAX = 500;

/** 허용한 태그와 색·크기·배치만 남긴 HTML. 각주는 <span data-note="내용"></span> */
export function sanitize(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const walk = (node) => [...node.childNodes].map((n) => {
    if (n.nodeType === Node.TEXT_NODE) return esc(n.textContent);
    if (n.nodeType !== Node.ELEMENT_NODE) return "";
    if (n.tagName === "BR") return "<br>";
    if (n.tagName === "HR") return "<hr>";
    if (["SCRIPT", "STYLE", "TEMPLATE", "IFRAME", "OBJECT", "SVG", "MATH"].includes(n.tagName.toUpperCase())) return "";
    if (n.hasAttribute("data-note")) {
      const note = n.getAttribute("data-note").trim().slice(0, NOTE_MAX);
      return note ? `<span data-note="${esc(note)}"></span>` : "";
    }
    let inner = walk(n);
    const st = n.style;
    // 색·크기는 span 하나로 모음 (font color=… 도 받아 줌)
    const color = n.tagName === "FONT" ? n.getAttribute("color") : st?.color;
    const bg = st?.backgroundColor;
    const size = SIZES.find((s) => s.css === st?.fontSize || (n.tagName === "FONT" && s.cmd === n.getAttribute("size")));
    const css = [color && SAFE_COLOR.test(color) ? `color:${color}` : "", bg && SAFE_COLOR.test(bg) && bg !== "rgba(0, 0, 0, 0)" ? `background-color:${bg}` : "",
      size && size.css !== "medium" ? `font-size:${size.css}` : ""].filter(Boolean).join(";");
    const line = st?.textDecorationLine || st?.textDecoration || "";
    if (st?.fontWeight === "bold" || Number(st?.fontWeight) >= 600) inner = `<b>${inner}</b>`;
    if (st?.fontStyle === "italic") inner = `<i>${inner}</i>`;
    if (line.includes("underline")) inner = `<u>${inner}</u>`;
    if (line.includes("line-through")) inner = `<s>${inner}</s>`;
    if (css) inner = `<span style="${css}">${inner}</span>`;
    const tag = TAGS[n.tagName];
    if (!tag) return inner;
    const align = ALIGNED.includes(tag) && ALIGNS.find((a) => a.css === (st?.textAlign || n.getAttribute("align")))?.css;
    return `<${tag}${align ? ` style="text-align:${align}"` : ""}>${inner}</${tag}>`;
  }).join("");
  return walk(tpl.content);
}

// 브라우저에 따라 outerHTML 은 속성 안의 < > 를 그대로 두므로, 글자만 뽑을 때 태그로 잘못 읽히지 않게 바꿈
const safeNotes = (html) => html.replace(/data-note="([^"]*)"/g, (_, s) => `data-note="${s.replace(/</g, "&lt;").replace(/>/g, "&gt;")}"`);

/** 줄바꿈으로 나뉜 글을 문단(div)마다 묶음. 문단 간격을 문단 안의 줄 간격과 따로 두려고 씀 */
function paragraphs(html) {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  const out = [];
  let line = null;
  const add = (piece) => { line = (line ?? "") + piece; };
  const close = () => { if (line !== null) out.push(`<div>${line || "<br>"}</div>`); line = null; };
  for (const n of tpl.content.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) {
      n.textContent.split("\n").forEach((s, i) => { if (i) { add(""); close(); } if (s) add(esc(s)); });
    } else if (n.tagName === "BR") { add(""); close(); }
    else if (BLOCKS.includes(n.tagName)) { close(); out.push(n.outerHTML); }
    else add(n.outerHTML);
  }
  close();
  return safeNotes(out.join(""));
}

const body = (content) => paragraphs(isRich(content) ? sanitize(content.slice(RICH_MARK.length)) : esc(content));
const noteList = (notes) => (notes.length ? `<ol class="rt-notes">${notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ol>` : "");

/** 화면용 HTML. 예전 글(그냥 글)은 글자 그대로. 각주가 있으면 맨 아래에 모아서 적음 */
export function toHtml(content) {
  const html = body(content);
  if (!html.includes("data-note=")) return html;
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  return html + noteList([...tpl.content.querySelectorAll("[data-note]")].map((n) => n.dataset.note));
}

/** 서식 도구 막대 + 입력칸. getValue()는 저장할 본문(내용이 없으면 "") */
export function richEditor(host, initial, onChange, { label = "내용", placeholder = "", paper = "grid-paper" } = {}) {
  const btn = (cmd, name, face = name) => `<button type="button" class="rt-btn" data-cmd="${cmd}" aria-label="${name}" title="${name}">${face}</button>`;
  const open = (id, face) => `<button type="button" class="rt-btn" data-pal="${id}" aria-expanded="false">${face}</button>`;
  const sep = '<span class="rt-sep"></span>';
  host.innerHTML = `<div class="rt-tools"><div class="rt-bar" role="toolbar" aria-label="글쓰기 도구">
      ${btn("undo", "되돌리기", "↶")}${btn("redo", "다시 하기", "↷")}${sep}
      ${btn("bold", "굵게", "<b>B</b>")}${btn("italic", "기울임", "<i>I</i>")}${btn("underline", "밑줄", "<u>U</u>")}${btn("strikeThrough", "취소선", "<s>S</s>")}${sep}
      ${open("size", "크기")}${open("align", "배치")}${open("list", "목록")}${sep}
      ${open("hl", '<span class="rt-hl">형광펜</span>')}${open("fc", '<span class="rt-fc">글씨 색</span>')}${sep}
      ${open("note", "각주")}${btn("removeFormat", "서식 지우기")}
    </div>
    <div class="rt-pal" data-for="size" hidden>${SIZES.map((s) => `<button type="button" class="rt-btn" data-size="${s.cmd}" aria-label="글자 ${s.name}" style="font-size:${s.css}">${s.name}</button>`).join("")}</div>
    <div class="rt-pal" data-for="align" hidden>${ALIGNS.map((a) => btn(a.cmd, `${a.name} 정렬`, a.name)).join("")}</div>
    <div class="rt-pal" data-for="list" hidden>${btn("insertUnorderedList", "글머리 목록", "• 글머리")}${btn("insertOrderedList", "번호 목록", "1. 번호")}
      <button type="button" class="rt-btn" data-quote>인용</button>${btn("insertHorizontalRule", "구분선")}</div>
    <div class="rt-pal" data-for="hl" hidden>${HIGHLIGHTS.map((h) => `<button type="button" class="rt-sw" data-hl="${h.value}" style="background:${h.value}" aria-label="형광펜 ${h.name}"></button>`).join("")}
      <button type="button" class="rt-btn" data-hl="transparent">형광펜 지우기</button></div>
    <div class="rt-pal" data-for="fc" hidden>${COLORS.map((c) => `<button type="button" class="rt-sw" data-fc="${c.value}" style="background:${c.value}" aria-label="글씨 색 ${c.name}"></button>`).join("")}</div>
    <div class="rt-pal" data-for="note" hidden><input class="rt-note" maxlength="${NOTE_MAX}" placeholder="각주 내용" aria-label="각주 내용">
      <button type="button" class="rt-btn" data-note-ok>넣기</button><button type="button" class="rt-btn" data-note-del hidden>각주 지우기</button></div></div>
    <div class="${paper} editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(label)}" data-placeholder="${esc(placeholder)}"></div>
    <div class="rt-foot"></div>`;
  const $ = (s) => host.querySelector(s), $$ = (s) => [...host.querySelectorAll(s)];
  const ed = $(".editor"), field = $(".rt-note");
  const marks = () => [...ed.querySelectorAll("[data-note]")];
  // 각주 표시는 통째로만 지워지게 함. 번호는 css 가 매기고, 안의 * 는 보이지 않음(비어 있으면 브라우저가 지워 버림)
  const lockMarks = () => marks().forEach((m) => { m.contentEditable = "false"; if (!m.textContent) m.textContent = "*"; });
  const drawFoot = () => { $(".rt-foot").innerHTML = noteList(marks().map((m) => m.dataset.note)); };
  const isEmpty = () => !ed.textContent.trim() && !ed.querySelector("img, hr, li, blockquote");

  ed.innerHTML = body(initial);
  lockMarks(); drawFoot();
  ed.classList.toggle("empty", isEmpty());

  const getValue = () => {
    const html = paragraphs(sanitize(ed.innerHTML));
    return plainText(RICH_MARK + html).trim() ? RICH_MARK + html : "";
  };
  const emit = () => {
    ed.classList.toggle("bare", !!ed.firstChild && !BLOCKS.includes(ed.firstChild.nodeName));
    ed.classList.toggle("empty", isEmpty());
    drawFoot();
    onChange(getValue());
  };

  const run = (cmd, value) => {
    ed.focus();
    document.execCommand("styleWithCSS", false, ["hiliteColor", "foreColor", "fontSize"].includes(cmd));
    document.execCommand(cmd, false, value);
    lockMarks(); emit(); syncState();
  };
  const inQuote = () => {
    const at = getSelection().anchorNode, el = at?.nodeType === Node.ELEMENT_NODE ? at : at?.parentElement;
    return !!el && ed.contains(el) && !!el.closest("blockquote") && ed.contains(el.closest("blockquote"));
  };
  const syncState = () => {
    $$("[data-cmd]").forEach((b) => {
      if (["removeFormat", "undo", "redo", "insertHorizontalRule"].includes(b.dataset.cmd)) return;
      try { b.setAttribute("aria-pressed", String(document.queryCommandState(b.dataset.cmd))); } catch { /* 지원 안 하면 표시만 생략 */ }
    });
    $("[data-quote]").setAttribute("aria-pressed", String(inQuote()));
  };
  const showPal = (id) => {
    $$(".rt-pal").forEach((p) => { p.hidden = p.dataset.for !== id; });
    $$("[data-pal]").forEach((x) => x.setAttribute("aria-expanded", String(x.dataset.pal === id)));
  };

  /* 각주: 쓰던 자리를 기억해 두고 내용을 받아서 넣음. 이미 있는 번호를 누르면 고침 */
  let spot = null, editingNote = null;
  const openNote = (mark) => {
    const sel = getSelection();
    spot = sel.rangeCount && ed.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    editingNote = mark;
    field.value = mark?.dataset.note ?? "";
    $("[data-note-ok]").textContent = mark ? "고치기" : "넣기";
    $("[data-note-del]").hidden = !mark;
    showPal("note");
    field.focus();
  };
  const putNote = () => {
    const note = field.value.trim();
    if (!note) { field.focus(); return; }
    if (editingNote) { editingNote.dataset.note = note; emit(); }
    else {
      ed.focus();
      const sel = getSelection(), r = spot ?? document.createRange();
      if (!spot) r.selectNodeContents(ed.lastElementChild ?? ed);
      r.collapse(false);
      // insertHTML 은 줄 끝의 각주를 다음 줄로 밀어내서 직접 끼워 넣음
      const mark = document.createElement("span");
      mark.dataset.note = note;
      r.insertNode(mark);
      r.setStartAfter(mark); r.collapse(true);
      sel.removeAllRanges(); sel.addRange(r);
      lockMarks(); emit();
    }
    editingNote = null; spot = null; field.value = "";
    showPal(null);
  };
  field.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); putNote(); }
    else if (e.key === "Escape") { showPal(null); ed.focus(); }
  });
  ed.addEventListener("click", (e) => { const m = e.target.closest("[data-note]"); if (m) openNote(m); });
  $(".rt-foot").addEventListener("click", (e) => { const li = e.target.closest("li"); if (li) openNote(marks()[[...li.parentNode.children].indexOf(li)]); });

  // 버튼을 눌러도 입력칸의 선택 영역이 풀리지 않게
  $(".rt-tools").addEventListener("mousedown", (e) => { if (e.target !== field) e.preventDefault(); });
  $(".rt-tools").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.cmd) run(d.cmd);
    else if (d.pal) {
      const shut = b.getAttribute("aria-expanded") === "true";
      if (shut) showPal(null); else if (d.pal === "note") openNote(null); else showPal(d.pal);
    } else if (d.size) run("fontSize", d.size);
    else if (d.hl) run("hiliteColor", d.hl);
    else if (d.fc) run("foreColor", d.fc);
    else if (d.quote !== undefined) { if (inQuote()) { run("outdent"); if (inQuote()) run("formatBlock", "div"); } else run("formatBlock", "blockquote"); }
    else if (d.noteOk !== undefined) putNote();
    else if (d.noteDel !== undefined) { editingNote?.remove(); editingNote = null; field.value = ""; showPal(null); ed.focus(); emit(); }
  });
  ed.addEventListener("input", () => { lockMarks(); emit(); });
  ed.addEventListener("keyup", syncState);
  ed.addEventListener("mouseup", syncState);
  // 다른 곳에서 복사해 온 글은 서식 없이 붙임
  ed.addEventListener("paste", (e) => {
    e.preventDefault();
    document.execCommand("insertText", false, e.clipboardData.getData("text/plain"));
  });
  return { getValue };
}
