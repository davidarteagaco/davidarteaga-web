// Carga una sola vez la foto y la información del perfil del bot (304) en WhatsApp Business,
// usando el token del servidor. Protegida con una clave de un solo uso (solo se guarda su SHA-256).
// Uso: POST /api/perfil-bot?clave=...  (GET muestra el perfil actual con la misma clave)
import { createHash } from "node:crypto";

const GRAPH = "https://graph.facebook.com/v23.0";
const APP_ID = "1067865012928530";
const CLAVE_SHA256 = "7ac34580794cca65a0ad78407d0ffce6ab86b0d137cc71999208f8dba1faa3a0";
const NOMBRE = "David Arteaga Gerente Comercial";
const FOTO = "https://www.davidarteaga.co/media/whatsapp/perfil-bot-304.jpg";

export const PERFIL = {
  about: "Asistente de David Arteaga®. Consultoría empresarial, Fábricas de Productividad y Banco Agrario. Responde las 24 horas.",
  description: [
    "Ayudo a las empresas a vender más y producir mejor: método, estrategia y ejecución.",
    "Este asistente responde sobre Gestión Comercial, Productividad Laboral, Fábricas de Productividad y Sostenibilidad, créditos del Banco Agrario y conferencias.",
    "Consultoría: lunes a viernes de 12 m a 2 p. m. (horario de receso bancario) y de 6 a 8 p. m.; sábados de 7 a. m. a 6 p. m. para Fábricas.",
    "Gerencia bancaria (Banco Agrario): lunes a viernes de 7 a. m. a 5 p. m.",
    "Correo del banco: David.arteaga@bancoagrario.gov.co",
  ].join("\n"),
  email: "contacto@davidarteaga.co",
  websites: ["https://www.davidarteaga.co/", "https://www.instagram.com/davidarteaga.co/"],
  vertical: "PROF_SERVICES",
};

const json = (o, status = 200) => new Response(JSON.stringify(o, null, 2), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });

async function graph(path, init = {}) {
  const r = await fetch(`${GRAPH}/${path}`, init);
  const t = await r.text();
  let b; try { b = JSON.parse(t); } catch { b = { raw: t }; }
  if (!r.ok) throw new Error(`${path.split("?")[0]}: ${JSON.stringify(b.error || b)}`);
  return b;
}

async function subirFoto(token) {
  const img = await fetch(FOTO);
  if (!img.ok) throw new Error(`foto: HTTP ${img.status}`);
  const bytes = new Uint8Array(await img.arrayBuffer());
  const s = await graph(`${APP_ID}/uploads?file_length=${bytes.length}&file_type=image/jpeg&access_token=${token}`, { method: "POST" });
  const u = await graph(s.id, { method: "POST", headers: { Authorization: `OAuth ${token}`, file_offset: "0" }, body: bytes });
  return u.h;
}

async function manejar(request) {
  const clave = new URL(request.url).searchParams.get("clave") || "";
  if (createHash("sha256").update(clave).digest("hex") !== CLAVE_SHA256) return json({ error: "No autorizado" }, 401);
  const token = process.env.WHATSAPP_TOKEN, phone = process.env.WHATSAPP_PHONE_ID;
  if (!token || !phone) return json({ error: "Faltan WHATSAPP_TOKEN o WHATSAPP_PHONE_ID" }, 500);
  const auth = { Authorization: `Bearer ${token}` };
  const campos = "about,description,email,websites,vertical,profile_picture_url";
  try {
    const accion = new URL(request.url).searchParams.get("accion");
    if (accion === "nombre") {
      // Solicitud de cambio de nombre visible: Meta la revisa antes de aplicarla.
      let envio = null;
      if (request.method === "POST") {
        envio = await graph(`${phone}?new_display_name=${encodeURIComponent(NOMBRE)}`, { method: "POST", headers: auth }).catch((e) => ({ error: String(e.message || e) }));
      }
      const estado = await graph(`${phone}?fields=verified_name,name_status,new_name_status,new_display_name,display_phone_number`, { headers: auth });
      return json({ ok: !envio?.error, envio, estado });
    }
    if (request.method === "POST") {
      const profile_picture_handle = await subirFoto(token);
      await graph(`${phone}/whatsapp_business_profile`, {
        method: "POST", headers: { ...auth, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", ...PERFIL, profile_picture_handle }),
      });
    }
    const actual = await graph(`${phone}/whatsapp_business_profile?fields=${campos}`, { headers: auth });
    return json({ ok: true, perfil: actual.data?.[0] || actual });
  } catch (e) {
    return json({ ok: false, error: String(e.message || e) }, 502);
  }
}
export const GET = manejar;
export const POST = manejar;
