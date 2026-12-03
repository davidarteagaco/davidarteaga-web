// Origen de los contactos: registro de visitas de la web y datos del panel /contactos/.
//   POST /api/origen   { s: "instagram", e: "visita" | "whatsapp" }  → suma una visita o un clic a WhatsApp
//   GET  /api/origen   (encabezado x-clave = PANEL_CLAVE)           → contactos del bot y visitas por origen
// Usa el mismo Redis de Upstash del bot (KV_REST_API_URL + KV_REST_API_TOKEN). No guarda datos personales
// de los visitantes: solo cuenta visitas por día y por origen.

const KV_URL = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function kv(...cmd) {
  if (!KV_URL() || !KV_TOKEN()) return undefined;
  try {
    const r = await fetch(KV_URL(), {
      method: "POST",
      headers: { Authorization: `Bearer ${KV_TOKEN()}`, "Content-Type": "application/json" },
      body: JSON.stringify(cmd),
    });
    return r.ok ? (await r.json()).result : undefined;
  } catch (e) {
    console.error("kv", e);
    return undefined;
  }
}

export const ORIGENES = ["web", "instagram", "facebook", "linkedin", "tiktok", "youtube", "google", "buscador", "otro"];
const EVENTOS = ["visita", "whatsapp"];
// Día en hora de Colombia (UTC-5, sin horario de verano).
export const dia = (d = new Date()) => new Date(d.getTime() - 5 * 3600e3).toISOString().slice(0, 10);

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export async function POST(request) {
  let b = {};
  try { b = JSON.parse(await request.text()); } catch { return json({ ok: false }, 400); }
  const s = ORIGENES.includes(b.s) ? b.s : "otro";
  const e = EVENTOS.includes(b.e) ? b.e : "visita";
  const k = `web:dia:${dia()}`;
  await kv("HINCRBY", k, `${s}:${e}`, "1");
  await kv("EXPIRE", k, String(400 * 86400));
  return json({ ok: true });
}

function igual(a = "", b = "") {
  if (!a || !b || a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

export async function GET(request) {
  const clave = process.env.PANEL_CLAVE;
  if (!clave) return json({ error: "sin_clave", mensaje: "Falta crear PANEL_CLAVE en Vercel." }, 503);
  if (!igual(request.headers.get("x-clave") || "", clave)) return json({ error: "clave" }, 401);
  if (!KV_URL() || !KV_TOKEN()) return json({ error: "sin_registro", mensaje: "Falta conectar Upstash Redis en Vercel." }, 503);

  const dias = Math.min(Math.max(+new URL(request.url).searchParams.get("dias") || 30, 1), 365);
  const fechas = Array.from({ length: dias }, (_, i) => dia(new Date(Date.now() - i * 86400e3)));
  const visitas = {};
  for (const f of fechas) {
    const h = await kv("HGETALL", `web:dia:${f}`);
    if (!h || !h.length) continue;
    visitas[f] = {};
    for (let i = 0; i < h.length; i += 2) visitas[f][h[i]] = +h[i + 1];
  }
  const raw = (await kv("HGETALL", "wa:contactos")) || [];
  const contactos = [];
  for (let i = 1; i < raw.length; i += 2) {
    try { contactos.push(JSON.parse(raw[i])); } catch {}
  }
  contactos.sort((a, b) => (b.ultima || "").localeCompare(a.ultima || ""));
  const eventos = ((await kv("LRANGE", "wa:leads", "0", "199")) || []).map((r) => { try { return JSON.parse(r); } catch { return null; } }).filter(Boolean);
  return json({ hoy: dia(), dias, visitas, contactos, eventos });
}
