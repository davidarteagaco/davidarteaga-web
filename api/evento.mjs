// Registro de eventos de la página (visitas, formulario, calculadoras, verificador, tablero).
// Solo nombres de evento permitidos; nunca datos personales.
import { contar, limpio } from "./_lib/medicion.mjs";

const PERMITIDOS = /^(visita|formulario|verificador-(si|no)|calculadora-[a-z0-9-]{1,24}|tablero-jugada|carrusel-clic|video-sonido|instagram)$/;

export async function registrar(e, o) {
  const evento = limpio(e, 40);
  if (!PERMITIDOS.test(evento)) return false;
  const origen = limpio(o, 30);
  await contar(origen ? `ev:${evento}:${origen}` : `ev:${evento}`);
  return true;
}

async function manejar(request) {
  const u = new URL(request.url);
  let e = u.searchParams.get("e"), o = u.searchParams.get("o");
  if (request.method === "POST" && !e) {
    try { const b = JSON.parse(await request.text()); e = b.e; o = b.o; } catch { /* cuerpo vacío */ }
  }
  const ok = await registrar(e, o);
  return new Response(null, { status: ok ? 204 : 400, headers: { "Cache-Control": "no-store" } });
}
export const GET = manejar;
export const POST = manejar;
