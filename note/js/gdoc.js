// 구글 독스가 내보낸 HTML 을 노트 본문으로 바꿈. 서식은 <style> 의 클래스로 오므로 글자마다 풀어서 붙이고,
// 각주는 노트의 각주로, 댓글은 빼고, 표는 한 줄에 한 행씩 적음

/** 독스 링크에서 문서 번호만. 링크가 아니면 null */
export const docId = (url) => /^\s*(?:https?:\/\/)?docs\.google\.com\/document\/(?:u\/\d+\/)?d\/(?!e\/)([\w-]{20,100})/.exec(url ?? "")?.[1] ?? null;

const SIZE = (pt) => (pt >= 18 ? "x-large" : pt >= 13.5 ? "large" : pt > 0 && pt <= 9 ? "small" : "");
const PLAIN_COLORS = ["rgb(0, 0, 0)", "rgb(255, 255, 255)", "#000000", "#ffffff"]; // 검은 글씨·흰 바탕은 테마를 따르게 뺌

/** 정리된 HTML. richtext.js 의 sanitize 를 한 번 더 거쳐 저장됨 */
export function docToHtml(source) {
  const doc = new DOMParser().parseFromString(source, "text/html");
  const sheet = new CSSStyleSheet();
  sheet.replaceSync([...doc.querySelectorAll("style")].map((s) => s.textContent.replace(/@import[^;]*;/g, "")).join("\n"));
  const rules = new Map();
  for (const r of sheet.cssRules) {
    const m = /^\.([\w-]+)$/.exec(r.selectorText ?? "");
    if (m) rules.set(m[1], r.style);
  }
  const css = (el, name) => {
    if (el.style?.getPropertyValue(name)) return el.style.getPropertyValue(name);
    for (const c of [...el.classList].reverse()) { const v = rules.get(c)?.getPropertyValue(name); if (v) return v; }
    return "";
  };
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // 각주와 댓글: 본문의 표시(#ftnt1, #cmnt1)와 맨 아래에 모인 내용
  const notes = new Map();
  for (const a of doc.querySelectorAll('a[id^="ftnt"], a[id^="cmnt"]')) {
    if (a.id.includes("_ref")) continue;
    const box = a.closest("div") ?? a.closest("p");
    if (!box) continue;
    if (a.id.startsWith("ftnt")) notes.set(a.id, box.textContent.replace(a.textContent, "").replace(/\s+/g, " ").trim());
    const line = box.previousElementSibling;
    if (line?.tagName === "HR") line.remove();
    box.remove();
  }

  const inline = (node) => [...node.childNodes].map((n) => {
    if (n.nodeType === Node.TEXT_NODE) return esc(n.textContent.replace(/[\n\t]+/g, " "));
    if (n.nodeType !== Node.ELEMENT_NODE) return "";
    if (n.tagName === "BR") return "<br>";
    const ref = /^#((?:ftnt|cmnt)\d+)$/.exec(n.getAttribute("href") ?? "")?.[1];
    if (ref) return notes.get(ref) ? `<span data-note="${esc(notes.get(ref))}"></span>` : "";
    let t = inline(n);
    if (!t) return "";
    const style = ["color", "background-color"].map((k) => [k, css(n, k)]).filter(([, v]) => v && v !== "transparent" && !PLAIN_COLORS.includes(v));
    const size = n.tagName === "SPAN" ? SIZE(parseFloat(css(n, "font-size"))) : "";
    if (size) style.push(["font-size", size]);
    if (Number(css(n, "font-weight")) >= 600 || css(n, "font-weight") === "bold") t = `<b>${t}</b>`;
    if (css(n, "font-style") === "italic") t = `<i>${t}</i>`;
    const line = css(n, "text-decoration-line") || css(n, "text-decoration");
    if (line.includes("underline")) t = `<u>${t}</u>`;
    if (line.includes("line-through")) t = `<s>${t}</s>`;
    return style.length ? `<span style="${esc(style.map((p) => p.join(":")).join(";"))}">${t}</span>` : t;
  }).join("");

  const block = (el) => {
    const tag = el.tagName;
    if (tag === "HR") return css(el, "page-break-before") || el.getAttribute("style")?.includes("page-break") ? "" : "<hr>";
    if (tag === "UL" || tag === "OL") return `<${tag.toLowerCase()}>${[...el.children].map((li) => `<li>${inline(li)}</li>`).join("")}</${tag.toLowerCase()}>`;
    if (tag === "TABLE") return [...el.rows].map((r) => `<div>${[...r.cells].map((c) => [...c.children].map(inline).filter(Boolean).join(" ") || inline(c)).join(" | ")}</div>`).join("");
    if (tag === "P" || /^H[1-6]$/.test(tag)) {
      const align = css(el, "text-align");
      return `<div${["center", "right", "justify"].includes(align) ? ` style="text-align:${align}"` : ""}>${inline(el) || "<br>"}</div>`;
    }
    return [...el.children].map(block).join("");
  };
  return [...doc.body.children].map(block).join("").replace(/^(<div><br><\/div>)+|(<div><br><\/div>)+$/g, "");
}
