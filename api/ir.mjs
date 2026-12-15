// Salida medida a WhatsApp: /api/ir?m=diagnostico&o=inicio
// Cuenta el clic y redirige al asistente de WhatsApp (bot, 304) con un mensaje listo y la referencia de origen,
// para saber desde qué parte de la página llegó cada conversación. m=directo abre el WhatsApp personal de David (322).
import { contar, limpio } from "./_lib/medicion.mjs";

export const WA = "573042614507"; // asistente (bot)
export const WA_DAVID = "573225347242"; // WhatsApp personal de David
export const MENSAJES = {
  diagnostico: "Hola David, quiero el diagnóstico gratuito para mi empresa.",
  califica: "Hola David, mi empresa cumple los requisitos de Fábricas de Productividad y quiero trabajar contigo como extensionista.",
  herramientas: "Hola David, calculé los indicadores de mi empresa en tu página y quiero revisarlos contigo.",
  whatsapp: "Hola David, vengo de tu página web.",
  directo: "Hola David, vengo de tu página web.",
  banca: "Hola David, quiero información sobre los créditos del Banco Agrario.",
};

export function destinoWhatsApp(m, o) {
  const motivo = MENSAJES[m] ? m : "whatsapp";
  const origen = limpio(o, 30) || "web";
  const texto = `${MENSAJES[motivo]} (Ref. web-${origen})`;
  const numero = motivo === "directo" ? WA_DAVID : WA;
  return { motivo, origen, url: `https://wa.me/${numero}?text=${encodeURIComponent(texto)}` };
}

export async function GET(request) {
  const u = new URL(request.url);
  const d = destinoWhatsApp(u.searchParams.get("m"), u.searchParams.get("o"));
  await contar(`wa:${d.motivo}:${d.origen}`);
  return new Response(null, { status: 302, headers: { Location: d.url, "Cache-Control": "no-store" } });
}
