// Tablero de métricas privado: /api/metricas?clave=... (variable METRICAS_CLAVE en Vercel).
// Muestra, por día, las visitas, los clics a WhatsApp y los eventos de los últimos 30 días.
import { kv, hoy } from "./_lib/medicion.mjs";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export async function GET(request) {
  const u = new URL(request.url);
  const clave = process.env.METRICAS_CLAVE;
  if (!clave || u.searchParams.get("clave") !== clave)
    return new Response("Acceso restringido.", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const dias = Math.min(90, Math.max(1, +u.searchParams.get("dias") || 30));
  const filas = [];
  for (let i = 0; i < dias; i++) {
    const f = hoy(new Date(Date.now() - i * 86400e3));
    const h = await kv("HGETALL", `metricas:${f}`);
    if (h === undefined) {
      return new Response("Falta conectar Upstash Redis en Vercel (KV_REST_API_URL y KV_REST_API_TOKEN).", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
    const o = {};
    for (let k = 0; k < (h || []).length; k += 2) o[h[k]] = +h[k + 1];
    filas.push([f, o]);
  }
  const total = {};
  filas.forEach(([, o]) => Object.entries(o).forEach(([k, v]) => (total[k] = (total[k] || 0) + v)));
  if (u.searchParams.get("formato") === "json") return Response.json({ dias, total, porDia: Object.fromEntries(filas) });
  const suma = (pre) => Object.entries(total).filter(([k]) => k.startsWith(pre)).reduce((a, [, v]) => a + v, 0);
  const visitas = total["ev:visita"] || 0, wa = suma("wa:");
  const conv = visitas ? ((wa / visitas) * 100).toFixed(1).replace(".", ",") + " %" : "—";
  const lista = Object.entries(total).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`).join("");
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Métricas · davidarteaga.co</title><style>body{font:15px/1.5 system-ui,sans-serif;background:#05070d;color:#e8edf8;max-width:760px;margin:auto;padding:24px}
h1{font-size:22px}.k{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:18px 0}.k div{background:#0d1426;border:1px solid #1f2b4a;border-radius:12px;padding:14px}
.k b{display:block;font-size:26px}table{width:100%;border-collapse:collapse}td{border-bottom:1px solid #1f2b4a;padding:6px 4px}td:last-child{text-align:right}small{color:#93a1c2}</style>
<h1>Métricas de los últimos ${dias} días</h1><div class="k"><div><b>${visitas}</b>visitas</div><div><b>${wa}</b>clics a WhatsApp</div><div><b>${conv}</b>de visitas que escriben</div></div>
<table>${lista || "<tr><td>Sin datos todavía</td><td></td></tr>"}</table><p><small>wa:motivo:origen = clic a WhatsApp y el lugar de la página. ev: = evento. Fuente: contadores propios del sitio.</small></p>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
