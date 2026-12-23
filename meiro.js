/**
 * meiro.kr 공통 — 사이트들이 저마다 다시 짜던 것을 한곳에 모았습니다.
 *
 * 왜 이 파일이 있나: 사이트가 열다섯 개인데 테마 바꾸기, 로그인 판정,
 * Supabase 연결 정보 같은 것을 저마다 복사해 두고 있었습니다. 한 군데를
 * 고치면 나머지는 안 고쳐져서, 실제로 로그인 판정 코드가 네 가지로
 * 갈라져 있었습니다. 앞으로는 여기만 고치면 됩니다.
 *
 * 불러 쓰는 법 — 꼭 상대 경로로 쓰십시오. 브라우저와 테스트(node)가
 * 같은 길을 쓸 수 있어야 하기 때문입니다.
 *   사이트/js/… 에서  import { esc } from "../../meiro.js?v=1";
 *   맨 위 파일에서    import { esc } from "./meiro.js?v=1";
 *
 * 고친 뒤에는 불러 쓰는 쪽의 ?v= 를 함께 올려 주십시오.
 */

/* ---------- Supabase 연결 ---------- */
// anon 키는 브라우저에 공개되는 키라서 여기 적어도 괜찮습니다.
// service_role 키는 절대 넣지 마십시오.
export const SUPABASE_URL = "https://eonixnwmqpiktmcaeznf.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVvbml4bndtcXBpa3RtY2Flem5mIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI3MjU3OTMsImV4cCI6MjEwODMwMTc5M30.2N_5RvUGwQUrBYEwq2EvuAoYTqa8faA9bWf2ZdDmB2U";

/** supabase-js 를 받아 오는 곳. 버전을 올릴 때는 여기 한 줄만 고치면 됩니다. */
export const SUPABASE_ESM = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";

/** 로그인 기록이 담기는 localStorage 열쇠 */
export const AUTH_KEY = "sb-eonixnwmqpiktmcaeznf-auth-token";

/* ---------- 작은 연장들 ---------- */

/** HTML 에 그대로 넣어도 되게 막아 둠 */
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** localStorage 를 못 쓰는 브라우저(사생활 보호 창 등)에서도 터지지 않게 */
export function remember(key, value) {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}
export function recall(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

/**
 * 로그인했는지 저장된 기록만으로 바로 판정합니다.
 * 접근 토큰이 만료됐어도 새로 고칠 수 있으면 로그인한 것으로 봅니다.
 * 화면을 깜빡이지 않게 하려는 어림짐작이고, 진짜 확인은 서버(RLS)가 합니다.
 */
export function signedIn() {
  try {
    const t = JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
    return !!(t && t.refresh_token);
  } catch { return false; }
}

/* ---------- Supabase 클라이언트 ---------- */

/**
 * 이 창에서 쓸 Supabase 클라이언트. 한 번만 만들어 두고 같이 씁니다.
 * 페이지 아래 FEEDBACK 칸이나 TODAY 칸도 같은 로그인을 쓰도록
 * window.__meiroSb 에 담고 "meiro-sb" 소식을 알립니다.
 *
 * @param {object} [test] 테스트에서 끼워 넣는 가짜 클라이언트
 */
export async function client(test) {
  if (test) { window.__meiroSb = test; dispatchEvent(new Event("meiro-sb")); return test; }
  if (window.__meiroSb) return window.__meiroSb;
  const { createClient } = await import(SUPABASE_ESM);
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true },
  });
  window.__meiroSb = sb;
  dispatchEvent(new Event("meiro-sb"));
  return sb;
}

/** 다른 스크립트가 먼저 만들어 둔 클라이언트를 기다렸다가 받습니다. 없으면 직접 만듭니다. */
export async function sharedClient(waitMs = 6000) {
  if (window.__meiroSb) return window.__meiroSb;
  const got = await new Promise((res) => {
    const t = setTimeout(() => res(null), waitMs);
    addEventListener("meiro-sb", () => { clearTimeout(t); res(window.__meiroSb); }, { once: true });
  });
  return got || client();
}

/* ---------- 테마 ---------- */

export const THEME_KEY = "meiro-theme";
export const THEME_LABEL = "라이트/다크 모드 바꾸기";

/** 지금 어두운 쪽인가 (고른 적 없으면 기기 설정을 따름) */
export function isDark() {
  const set = document.documentElement.dataset.theme;
  return set ? set === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
}

/** 밝기를 뒤집고 기억해 둡니다. */
export function toggleTheme() {
  const root = document.documentElement;
  root.dataset.theme = isDark() ? "light" : "dark";
  remember(THEME_KEY, root.dataset.theme);
  return root.dataset.theme;
}

let themeWired = false;
/**
 * [data-act="theme"] 가 붙은 단추를 모두 밝기 단추로 만듭니다.
 * 화면을 다시 그려도 되도록 위임으로 한 번만 걸어 둡니다.
 *
 * 머리글에서 저장된 밝기를 미리 입히는 한 줄은 각 쪽의 <head> 에 그대로
 * 둡니다. 바깥 파일로 빼면 글이 한 번 밝게 보였다가 어두워지기 때문입니다.
 */
export function initTheme() {
  if (themeWired) return;
  themeWired = true;
  document.addEventListener("click", (e) => {
    if (e.target.closest('[data-act="theme"]')) toggleTheme();
  });
}
