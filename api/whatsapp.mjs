// Bot de WhatsApp de David Arteaga® — WhatsApp Cloud API (Meta) en una función de Vercel.
// Webhook: https://davidarteaga.co/api/whatsapp
//
// Variables de entorno (Vercel → Settings → Environment Variables):
//   WHATSAPP_TOKEN          Token de acceso permanente (usuario del sistema de Meta Business)
//   WHATSAPP_PHONE_ID       Phone number ID del número conectado
//   WHATSAPP_VERIFY_TOKEN   Texto que tú inventas para verificar el webhook en Meta
//   WHATSAPP_APP_SECRET     App secret de la app de Meta (valida la firma de cada mensaje)
//   OWNER_WHATSAPP          (opcional) número de David para avisos de nuevos contactos, p. ej. 573225347242
//   OWNER_TEMPLATE          (opcional) plantilla aprobada para el aviso; si no hay, se intenta texto libre

import crypto from "node:crypto";

const GRAPH = "https://graph.facebook.com/v23.0";
const SITE = "https://davidarteaga.co";

// ---------- Contenido ----------
const BIENVENIDA =
  "Soy el asistente de *David Arteaga®*.\n\n" +
  "Ayudo a las empresas a *vender más y producir mejor* con estrategia, indicadores y ejecución.\n\n" +
  "Elige una opción del menú y te respondo de inmediato. Si prefieres hablar con David, escoge «Hablar con David».";

const MENU = {
  type: "list",
  header: { type: "text", text: "David Arteaga®" },
  body: { text: "¿En qué te puedo ayudar?" },
  footer: { text: "Vender más y producir mejor" },
  action: {
    button: "Ver opciones",
    sections: [
      {
        title: "Para tu empresa",
        rows: [
          { id: "diag", title: "Diagnóstico gratuito", description: "Revisemos ventas y productividad de tu empresa" },
          { id: "fabricas", title: "Fábricas Productividad", description: "Programa con la Cámara de Comercio (hasta 60 h)" },
          { id: "comercial", title: "Gestión comercial", description: "Clientes, embudo, conversión e indicadores" },
          { id: "productividad", title: "Productividad laboral", description: "Cargas, procesos y productividad por trabajador" },
        ],
      },
      {
        title: "Otros",
        rows: [
          { id: "charlas", title: "Conferencias y talleres", description: "Para equipos, gremios y universidades" },
          { id: "david", title: "Hablar con David", description: "Te responde personalmente" },
        ],
      },
    ],
  },
};

const RESPUESTAS = {
  diag: {
    text:
      "*Diagnóstico gratuito*\n\n" +
      "En una sesión revisamos tus ventas, tus clientes y la forma como trabaja tu equipo, y te digo dónde está la mayor oportunidad.\n\n" +
      "Para agendarlo, respóndeme en un solo mensaje:\n" +
      "1. Tu nombre\n2. Empresa y a qué se dedica\n3. Municipio\n4. Número de trabajadores\n5. El reto principal que quieres resolver\n\n" +
      "También puedes llenar el formulario: " + SITE + "/#asesoria",
    buttons: [{ id: "menu", title: "Volver al menú" }, { id: "david", title: "Hablar con David" }],
  },
  fabricas: {
    text:
      "*Fábricas de Productividad y Sostenibilidad*\n\n" +
      "Es un programa de iNNpulsa Colombia con las cámaras de comercio. En Antioquia lo opera la Cámara de Comercio de Medellín para Antioquia.\n\n" +
      "• Hasta *60 horas* de consultoría en tu empresa.\n" +
      "• Meta: mejorar al menos *8 %* un indicador clave.\n" +
      "• Tu empresa aporta solo una parte (contrapartida máxima por 60 h): micro 10 % ($1.410.000), pequeña 20 % ($2.820.000), mediana 30 % ($4.230.000).\n\n" +
      "Requisitos básicos: manufactura, agroindustria o servicios; mínimo 2 años de constituida y 4 personas vinculadas; matrícula mercantil activa.\n\n" +
      "Soy extensionista habilitado en *Gestión Comercial* y *Productividad Laboral*. Más información: " + SITE + "/fabricas-de-productividad/\n\n" +
      "_Las condiciones las define el programa y pueden cambiar; te confirmo las vigentes antes de inscribirte._",
    buttons: [{ id: "diag", title: "Quiero inscribirme" }, { id: "menu", title: "Volver al menú" }],
  },
  comercial: {
    text:
      "*Gestión comercial*\n\n" +
      "Trabajamos sobre lo que mueve tus ingresos:\n" +
      "• Segmentación de clientes y mercados\n" +
      "• Embudo de ventas y tasa de conversión\n" +
      "• Ticket promedio, frecuencia de compra y cartera\n" +
      "• Modelo de seguimiento para tu equipo comercial\n" +
      "• Tablero de indicadores para decidir con datos\n\n" +
      "Primero medimos la línea base y después ejecutamos. Así sabes qué funcionó.",
    buttons: [{ id: "diag", title: "Diagnóstico gratuito" }, { id: "menu", title: "Volver al menú" }],
  },
  productividad: {
    text:
      "*Productividad laboral*\n\n" +
      "Tener a la gente ocupada no significa ser productivo. Medimos y mejoramos:\n" +
      "• Productividad por trabajador y línea base\n" +
      "• Cargas laborales y actividades que no aportan al cargo\n" +
      "• Procesos, tiempos y estandarización\n" +
      "• Seguimiento del desempeño con indicadores\n\n" +
      "El objetivo es producir mejor con los recursos que ya tienes.",
    buttons: [{ id: "diag", title: "Diagnóstico gratuito" }, { id: "menu", title: "Volver al menú" }],
  },
  charlas: {
    text:
      "*Conferencias y talleres*\n\n" +
      "Temas: estrategia comercial, productividad laboral, liderazgo, indicadores de gestión e inteligencia artificial aplicada a las empresas.\n\n" +
      "Cuéntame en un mensaje: entidad, tema, fecha tentativa, ciudad y número de asistentes, y David te envía la propuesta.",
    buttons: [{ id: "david", title: "Hablar con David" }, { id: "menu", title: "Volver al menú" }],
  },
  david: {
    text:
      "Listo. Le avisé a David y te responderá personalmente por este chat.\n\n" +
      "Mientras tanto, cuéntame en un mensaje cómo te puedo ayudar para que llegue con todo el contexto.",
    buttons: [{ id: "menu", title: "Volver al menú" }],
    notify: true,
  },
};

const SALUDOS = /^(hola|buen[oa]s?|buenas|hi|hello|menu|menú|inicio|empezar|info|información|informacion)\b/i;

// ---------- Utilidades ----------
async function wa(payload) {
  const r = await fetch(`${GRAPH}/${process.env.WHATSAPP_PHONE_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
  });
  if (!r.ok) console.error("WhatsApp API", r.status, await r.text());
  return r.ok;
}

const sendText = (to, body) => wa({ to, type: "text", text: { body, preview_url: true } });
const sendMenu = (to) => wa({ to, type: "interactive", interactive: MENU });
const sendButtons = (to, text, buttons) =>
  wa({
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: text.slice(0, 1024) },
      action: { buttons: buttons.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id, title: b.title.slice(0, 20) } })) },
    },
  });

async function reply(to, id) {
  const r = RESPUESTAS[id];
  if (!r) return sendMenu(to);
  // Los botones aceptan hasta 1.024 caracteres: si el texto es más largo, va como texto y luego los botones.
  if (r.text.length > 1024) {
    await sendText(to, r.text);
    await sendButtons(to, "¿Qué quieres hacer ahora?", r.buttons);
  } else {
    await sendButtons(to, r.text, r.buttons);
  }
}

async function notifyOwner(from, name, motivo, texto = "") {
  const owner = process.env.OWNER_WHATSAPP;
  if (!owner || owner === from) return;
  const resumen = `${name || "Sin nombre"} (+${from}) · ${motivo}${texto ? " · " + texto.slice(0, 300) : ""}`;
  if (process.env.OWNER_TEMPLATE) {
    return wa({
      to: owner,
      type: "template",
      template: {
        name: process.env.OWNER_TEMPLATE,
        language: { code: "es" },
        components: [{ type: "body", parameters: [{ type: "text", text: resumen }] }],
      },
    });
  }
  return sendText(owner, `Nuevo contacto en el bot: ${resumen}`);
}

function validSignature(raw, header) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true; // sin secreto configurado no se puede validar (solo para pruebas)
  if (!header?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  const got = header.slice(7);
  return got.length === expected.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

// ---------- Lógica del bot ----------
export async function handleMessage(msg, contact) {
  const from = msg.from;
  const name = contact?.profile?.name?.split(" ")[0] || "";

  // Marca el mensaje como leído
  wa({ status: "read", message_id: msg.id }).catch(() => {});

  if (msg.type === "interactive") {
    const id = msg.interactive?.list_reply?.id || msg.interactive?.button_reply?.id;
    if (id === "menu") return sendMenu(from);
    await reply(from, id);
    if (RESPUESTAS[id]?.notify) await notifyOwner(from, contact?.profile?.name, "pidió hablar con David");
    return;
  }

  const text = (msg.text?.body || "").trim();

  if (!text || SALUDOS.test(text)) {
    await sendText(from, `Hola${name ? ", " + name : ""}. ` + BIENVENIDA);
    return sendMenu(from);
  }

  // Mensajes largos o con datos: se tratan como solicitud y se avisa a David.
  if (text.length >= 40) {
    await sendButtons(
      from,
      "Gracias. Recibí tu mensaje y David te responderá personalmente en este chat lo antes posible.",
      [{ id: "menu", title: "Volver al menú" }]
    );
    return notifyOwner(from, contact?.profile?.name, "dejó una solicitud", text);
  }

  return sendMenu(from);
}

// ---------- Endpoints ----------
export async function GET(request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (mode === "subscribe" && token && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(challenge, { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-hub-signature-256"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  let body;
  try { body = JSON.parse(raw); } catch { return new Response("Bad request", { status: 400 }); }

  const tasks = [];
  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const v = change.value || {};
      // Con coexistencia, los mensajes que David escribe desde la app llegan como "smb_message_echoes": se ignoran.
      if (change.field !== "messages") continue;
      for (const msg of v.messages || []) {
        const contact = (v.contacts || []).find((c) => c.wa_id === msg.from);
        tasks.push(handleMessage(msg, contact).catch((e) => console.error("bot", e)));
      }
    }
  }
  await Promise.all(tasks);
  return new Response("OK", { status: 200 });
}
