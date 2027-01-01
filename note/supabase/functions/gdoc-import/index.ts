// MEIRONOTE 구글 독스 백업: 링크로 공개된 문서를 HTML 로 받아 옴 (브라우저에서는 CORS 때문에 바로 못 받음)
// 승인된 사용자로 로그인한 상태에서만 쓸 수 있고, docs.google.com 의 문서 번호만 받음.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const ALLOWED = ["https://meiro.kr", "https://www.meiro.kr"];
const MAX = 30 * 1024 * 1024; // 사진이 글 안에 들어 있어 클 수 있음. 사진은 빼고 돌려줌

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ALLOWED.includes(origin) ? origin : ALLOWED[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const headers = cors(req.headers.get("Origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "POST로 요청해 주십시오." }, 405);

  // 로그인한 사용자이고 승인됐는지 확인
  const auth = req.headers.get("Authorization") ?? "";
  const user = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: SUPABASE_ANON_KEY } });
  if (!user.ok) return json({ error: "로그인이 필요합니다." }, 401);
  const { id: uid } = await user.json();
  const approved = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_approved`, {
    method: "POST",
    headers: { Authorization: auth, apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ _user_id: uid }),
  });
  if (!approved.ok || (await approved.json()) !== true) return json({ error: "승인된 사용자만 쓸 수 있습니다." }, 403);

  const { id } = await req.json().catch(() => ({ id: "" }));
  if (typeof id !== "string" || !/^[\w-]{20,100}$/.test(id)) return json({ error: "구글 독스 링크가 아닙니다." });

  let res: Response;
  try {
    res = await fetch(`https://docs.google.com/document/d/${id}/export?format=html`, { signal: AbortSignal.timeout(25000) });
  } catch {
    return json({ error: "구글에서 문서를 받지 못했습니다. 잠시 뒤 다시 해 주십시오." });
  }
  // 공개되지 않은 문서는 로그인 화면으로 넘어감
  if ([401, 403].includes(res.status) || new URL(res.url).hostname === "accounts.google.com") {
    return json({ error: "이 문서는 비공개입니다. 구글 독스의 공유에서 '링크가 있는 모든 사용자'가 볼 수 있게 바꾼 뒤 다시 붙여넣어 주십시오.", private: true });
  }
  if (res.status === 404) return json({ error: "문서를 찾을 수 없습니다. 링크를 확인해 주십시오." });
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("text/html")) return json({ error: `구글에서 문서를 받지 못했습니다 (${res.status}).` });
  if (Number(res.headers.get("content-length") ?? 0) > MAX) return json({ error: "문서가 너무 큽니다." });
  const raw = await res.text();
  if (raw.length > MAX) return json({ error: "문서가 너무 큽니다." });

  const images = (raw.match(/<img\b/g) ?? []).length;
  const name = /filename\*=UTF-8''([^;]+)/i.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "";
  let title = "";
  try { title = decodeURIComponent(name).replace(/\.html?$/i, ""); } catch { /* 제목 없이 */ }
  return json({ title, images, html: raw.replace(/<img\b[^>]*>/g, "") });
});
