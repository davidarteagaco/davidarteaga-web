// Medición propia y gratuita: cuenta clics y eventos por día en Upstash Redis (si está conectado)
// y siempre deja una línea en los registros de Vercel. No guarda datos personales.
const KV_URL = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export async function kv(...cmd) {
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

// Fecha en hora de Colombia (UTC-5), formato AAAA-MM-DD
export const hoy = (d = new Date()) => new Date(d.getTime() - 5 * 3600e3).toISOString().slice(0, 10);
export const limpio = (s, max = 40) => String(s || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, max);

export async function contar(campo, fecha = hoy()) {
  console.log(JSON.stringify({ medicion: campo, fecha }));
  await kv("HINCRBY", `metricas:${fecha}`, campo, 1);
  await kv("EXPIRE", `metricas:${fecha}`, String(400 * 86400));
}
