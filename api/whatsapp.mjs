// Bot de WhatsApp de David Arteaga® — WhatsApp Cloud API (Meta) en una función de Vercel.
// Webhook: https://www.davidarteaga.co/api/whatsapp
// Guía de activación y flujos: docs/bot-whatsapp.md
//
// Variables de entorno (Vercel → Settings → Environment Variables):
//   WHATSAPP_TOKEN          Token permanente (usuario del sistema de Meta Business)
//   WHATSAPP_PHONE_ID       Phone number ID del número conectado
//   WHATSAPP_VERIFY_TOKEN   Texto que tú inventas para verificar el webhook en Meta
//   WHATSAPP_APP_SECRET     App secret de la app de Meta (valida la firma de cada mensaje)
//   OWNER_WHATSAPP          (opcional) número personal de David para avisos, p. ej. 57300...
//   OWNER_TEMPLATE          (opcional) plantilla aprobada para el aviso (un parámetro de texto en el cuerpo)
//   CALENDAR_URL            (opcional) enlace de agenda (Google Calendar, Calendly, Cal.com)
//   LEADS_WEBHOOK_URL       (opcional) recibe cada contacto en JSON (p. ej. Google Apps Script → Hoja de cálculo)
//   KV_REST_API_URL + KV_REST_API_TOKEN (o UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
//                           (opcional) Redis de Upstash desde el Marketplace de Vercel: guarda contactos,
//                           evita respuestas duplicadas y pausa el bot cuando David conversa personalmente.

import crypto from "node:crypto";

const GRAPH = "https://graph.facebook.com/v23.0";
const SITE = "https://www.davidarteaga.co";
const PAUSA_HORAS = 12; // tiempo que el bot calla en un chat cuando David responde personalmente

// ---------- Contenido ----------
const BIENVENIDA =
  "Soy el asistente de *David Arteaga®*.\n\n" +
  "Ayudo a las empresas a *vender más y producir mejor* con estrategia, indicadores y ejecución.\n\n" +
  "Puedes hacer un diagnóstico rápido de 2 minutos, agendar una sesión o hablar directamente con David.\n\n" +
  "_Al continuar autorizas el tratamiento de tus datos para responderte, según " + SITE + "/politica-de-datos.html_";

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
          { id: "dx", title: "Diagnóstico rápido", description: "7 preguntas sobre ventas y productividad" },
          { id: "ag", title: "Agendar sesión", description: "Sábados presencial o videollamada de 2 horas" },
          { id: "fabricas", title: "Fábricas Productividad", description: "Programa con la Cámara de Comercio (hasta 60 h)" },
          { id: "comercial", title: "Gestión comercial", description: "Clientes, embudo, conversión e indicadores" },
          { id: "productividad", title: "Productividad laboral", description: "Cargas, procesos y productividad por trabajador" },
          { id: "tools", title: "Herramientas gratis", description: "Calculadoras de ventas y productividad" },
        ],
      },
      {
        title: "Más",
        rows: [
          { id: "charlas", title: "Conferencias y talleres", description: "Para equipos, gremios y universidades" },
          { id: "redes", title: "Contenido y redes", description: "Instagram, LinkedIn, YouTube y la web" },
          { id: "david", title: "Hablar con David", description: "Te responde personalmente" },
        ],
      },
    ],
  },
};

const MENU_BTN = { id: "menu", title: "Volver al menú" };
const DX_BTN = { id: "dx", title: "Diagnóstico rápido" };
const AG_BTN = { id: "ag", title: "Agendar sesión" };
const DAVID_BTN = { id: "david", title: "Hablar con David" };

const T = (slug) => `${SITE}/finanzas/${slug}/`;

const RESPUESTAS = {
  fabricas: {
    text:
      "*Fábricas de Productividad y Sostenibilidad*\n\n" +
      "Es un programa de iNNpulsa Colombia con las cámaras de comercio. En Antioquia lo opera la Cámara de Comercio de Medellín para Antioquia.\n\n" +
      "• Hasta *60 horas* de consultoría en tu empresa.\n" +
      "• Meta: mejorar al menos *8 %* un indicador clave.\n" +
      "• Tu empresa aporta solo una parte (contrapartida máxima por 60 h): micro 10 % ($1.410.000), pequeña 20 % ($2.820.000), mediana 30 % ($4.230.000).\n\n" +
      "Requisitos básicos: manufactura, agroindustria o servicios; mínimo 2 años de constituida y 4 personas vinculadas; matrícula mercantil activa.\n\n" +
      "Soy extensionista habilitado en *Gestión Comercial* y *Productividad Laboral*. Más información: " + SITE + "/fabricas-de-productividad/\n\n" +
      "_Las condiciones las define el programa y pueden cambiar; te confirmo las vigentes antes de inscribirte. La elección del extensionista es libre y la hace tu empresa._",
    buttons: [DX_BTN, AG_BTN, MENU_BTN],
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
      "Primero medimos la línea base y después ejecutamos. Así sabes qué funcionó.\n\n" +
      "Prueba gratis: " + T("tasa-conversion-clientes"),
    buttons: [DX_BTN, AG_BTN, MENU_BTN],
  },
  productividad: {
    text:
      "*Productividad laboral*\n\n" +
      "Tener a la gente ocupada no significa ser productivo. Medimos y mejoramos:\n" +
      "• Productividad por trabajador y línea base\n" +
      "• Cargas laborales y actividades que no aportan al cargo\n" +
      "• Procesos, tiempos y estandarización\n" +
      "• Seguimiento del desempeño con indicadores\n\n" +
      "El objetivo es producir mejor con los recursos que ya tienes.\n\n" +
      "Prueba gratis: " + T("productividad-laboral-pl"),
    buttons: [DX_BTN, AG_BTN, MENU_BTN],
  },
  tools: {
    text:
      "*Herramientas gratuitas*\n" +
      "Se calculan en tu navegador; no piden registro.\n\n" +
      "*Gestión comercial*\n" +
      "• Ventas y cumplimiento: " + T("ventas") + "\n" +
      "• Tasa de conversión: " + T("tasa-conversion-clientes") + "\n" +
      "• Ticket promedio de compra: " + T("ticket-promedio-compra") + "\n" +
      "• Clientes activos: " + T("clientes-activos") + "\n" +
      "• Clientes rentables: " + T("clientes-rentables") + "\n" +
      "• Valor vitalicio del cliente: " + T("valor-vitalicio-cliente") + "\n\n" +
      "*Productividad laboral*\n" +
      "• Productividad laboral (PL): " + T("productividad-laboral-pl") + "\n" +
      "• Costo de actividades que no aportan (CANAC): " + T("canac-costo-actividades") + "\n" +
      "• PANAC: " + T("panac") + "\n\n" +
      "Todas: " + SITE + "/finanzas/\n\n" +
      "Si quieres, te ayudo a interpretar el resultado.",
    buttons: [DAVID_BTN, AG_BTN, MENU_BTN],
  },
  resultado: {
    text:
      "Con gusto revisamos tu resultado.\n\n" +
      "Envíame en un mensaje el valor que obtuviste, el período que mediste y qué decisión quieres tomar con él. David lo revisa y te responde por este chat.\n\n" +
      "_Una calculadora da una referencia; para decidir hay que validar la fuente de los datos y el período._",
    buttons: [AG_BTN, MENU_BTN],
    notify: "quiere revisar el resultado de una herramienta",
  },
  charlas: {
    text:
      "*Conferencias y talleres*\n\n" +
      "Temas: estrategia comercial, productividad laboral, liderazgo, indicadores de gestión e inteligencia artificial aplicada a las empresas.\n\n" +
      "Cuéntame en un mensaje: entidad, tema, fecha tentativa, ciudad y número de asistentes, y David te envía la propuesta.",
    buttons: [DAVID_BTN, MENU_BTN],
  },
  redes: {
    text:
      "*Contenido de David Arteaga®*\n\n" +
      "• Instagram: https://www.instagram.com/davidarteaga.co\n" +
      "• Instagram personal: https://www.instagram.com/david.arteagaoficial\n" +
      "• LinkedIn: https://www.linkedin.com/in/david-alejandro-arteaga-taborda-59115a249/\n" +
      "• YouTube: https://www.youtube.com/@davidarteaga.c0\n" +
      "• TikTok: https://www.tiktok.com/@davidarteaga.c0\n" +
      "• Web: " + SITE + "\n\n" +
      "Ventas, productividad, gerencia e inteligencia artificial aplicada a las empresas.",
    buttons: [DX_BTN, MENU_BTN],
  },
  david: {
    // Si DAVID_WA está configurado (número personal de David), la conversación humana pasa a ese chat.
    text: process.env.DAVID_WA
      ? "Con gusto. David atiende personalmente en su WhatsApp:\n\n" +
        "https://wa.me/" + process.env.DAVID_WA + "?text=" + encodeURIComponent("Hola David, vengo del asistente y quiero conversar contigo.") +
        "\n\nYa le avisé que vas a escribirle. Si prefieres volver a las opciones automáticas, escribe *menú*."
      : "Listo. Le avisé a David y te responderá personalmente por este chat.\n\n" +
        "Mientras tanto, cuéntame en un mensaje cómo te puedo ayudar para que llegue con todo el contexto. Si quieres volver a las opciones automáticas, escribe *menú*.",
    buttons: [MENU_BTN],
    notify: "pidió hablar con David",
    pause: true,
  },
};

// ---------- Diagnóstico rápido (sin base de datos: las respuestas viajan en el id del botón) ----------
// Cada pregunta: opciones con [título, puntos de brecha]. 0 = práctica instalada, 2 = brecha.
export const DX = [
  { key: "sector", q: "1/7 · ¿A qué se dedica tu empresa?",
    opts: [["Manufactura", 0], ["Agroindustria", 0], ["Servicios", 0], ["Comercio", 0], ["Otra actividad", 0]] },
  { key: "tamano", q: "2/7 · ¿Cuántas personas trabajan en la empresa (con cualquier tipo de contrato)?",
    opts: [["1 a 3", 0], ["4 a 10", 0], ["11 a 50", 0], ["51 a 200", 0], ["Más de 200", 0]] },
  { key: "v1", area: "ventas", q: "3/7 · ¿Revisas cada mes las ventas por cliente o por producto?",
    opts: [["Sí, con datos", 0], ["A veces", 1], ["No", 2]] },
  { key: "v2", area: "ventas", q: "4/7 · ¿Sabes cuántas cotizaciones o contactos terminan en venta?",
    opts: [["Sí, lo mido", 0], ["Aproximado", 1], ["No", 2]] },
  { key: "p1", area: "productividad", q: "5/7 · ¿Mides cuánto produce o vende cada trabajador?",
    opts: [["Sí, cada mes", 0], ["Parcialmente", 1], ["No", 2]] },
  { key: "p2", area: "productividad", q: "6/7 · ¿Los procesos clave están definidos y el equipo tiene metas medibles?",
    opts: [["Sí", 0], ["En parte", 1], ["No", 2]] },
  { key: "reto", q: "7/7 · ¿Cuál es el reto que más te preocupa hoy?",
    opts: [["Vender más", 0], ["Mejorar el margen", 0], ["Recuperar cartera", 0], ["Equipo rinde poco", 0], ["Procesos lentos", 0], ["Decidir con datos", 0]] },
];

const RETO_TOOLS = [
  ["ventas", "tasa-conversion-clientes", "ticket-promedio-compra"],
  ["clientes-rentables", "valor-vitalicio-cliente"],
  ["clientes-activos", "cumplimiento-ventas"],
  ["productividad-laboral-pl", "canac-costo-actividades"],
  ["canac-costo-actividades", "panac"],
  ["ventas", "productividad-laboral-pl", "presupuesto"],
];

function dxQuestion(answers) {
  const step = answers.length;
  const d = DX[step];
  const ids = d.opts.map(([t], i) => ({ id: `dx${answers}${i}`, title: t }));
  if (ids.length <= 3) return { kind: "buttons", text: d.q, buttons: ids };
  return {
    kind: "list",
    interactive: {
      type: "list",
      body: { text: d.q },
      action: { button: "Elegir", sections: [{ title: "Opciones", rows: ids }] },
    },
  };
}

export function dxResult(answers) {
  const a = [...answers].map(Number);
  const pick = (k) => DX[k].opts[a[k]][0];
  const gap = (area) => DX.reduce((s, d, k) => s + (d.area === area ? d.opts[a[k]][1] : 0), 0); // 0 a 4
  const gv = gap("ventas"), gp = gap("productividad");
  const nivel = (g) => (g >= 3 ? "brecha alta" : g >= 1 ? "brecha media" : "práctica instalada");

  let foco;
  if (gv === 0 && gp === 0) foco = "Ya mides lo básico. El siguiente paso es fijar metas con línea base y hacer seguimiento mensual.";
  else if (gv >= gp) foco = "Empieza por *gestión comercial*: medir ventas por cliente y la conversión muestra dónde se pierde dinero antes de invertir en más publicidad o más vendedores.";
  else foco = "Empieza por *productividad laboral*: medir la producción por trabajador y las actividades que no aportan muestra cuánto rinde hoy el equipo.";

  const tools = RETO_TOOLS[a[6]].map((s) => "• " + T(s)).join("\n");

  // Lectura de requisitos básicos de Fábricas de Productividad (sector y personas vinculadas).
  const sectorOk = a[0] <= 2, tamanoOk = a[1] >= 1;
  let fps;
  if (sectorOk && tamanoOk) fps = "Por sector y tamaño, tu empresa *podría* aplicar a Fábricas de Productividad. Falta verificar antigüedad (2 años) y matrícula mercantil activa.";
  else if (!tamanoOk) fps = "Fábricas de Productividad pide mínimo 4 personas vinculadas; con una sesión de asesoría podemos trabajar igual sobre tus indicadores.";
  else fps = "Fábricas de Productividad atiende manufactura, agroindustria y servicios; revisamos con la Cámara si tu actividad aplica.";

  const text =
    "*Resultado de tu diagnóstico rápido*\n\n" +
    `Ventas: ${nivel(gv)}\nProductividad: ${nivel(gp)}\nReto principal: ${pick(6)}\n\n` +
    foco + "\n\n" +
    "*Para medir hoy mismo:*\n" + tools + "\n\n" +
    fps + "\n\n" +
    "_Es una lectura preliminar con tus respuestas, no reemplaza la medición con datos de la empresa._";

  const resumen = `Diagnóstico: ${pick(0)}, ${pick(1)} personas, ventas ${nivel(gv)}, productividad ${nivel(gp)}, reto: ${pick(6)}`;
  return { text, resumen };
}

// ---------- Agenda ----------
export const AGENDA = [
  ["Sábado Medellín", "Presencial, sábado entre 6 a. m. y 6 p. m. en Medellín"],
  ["Sábado Caucasia", "Presencial, sábado entre 6 a. m. y 6 p. m. en Caucasia"],
  ["Sábado otro municipio", "Presencial, sábado, en otro municipio de Antioquia"],
  ["Videollamada 2 h", "Videollamada de 2 horas, cualquier día de la semana"],
];
const FRANJAS = ["Mañana", "Tarde", "Me da igual"];

function agendaMenu() {
  return {
    type: "list",
    body: { text: "*Agendar sesión*\n\nAtiendo los sábados de 6 a. m. a 6 p. m. de forma presencial, y por videollamada de 2 horas cualquier día de la semana, para que tu operación no se detenga.\n\n¿Qué modalidad prefieres?" },
    action: {
      button: "Elegir modalidad",
      sections: [{ title: "Modalidad", rows: AGENDA.map(([t, d], i) => ({ id: `ag${i}`, title: t, description: d })) }],
    },
  };
}

// ---------- Utilidades de WhatsApp ----------
async function wa(payload) {
  const r = await fetch(`${GRAPH}/${process.env.WHATSAPP_PHONE_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
  });
  if (!r.ok) console.error("WhatsApp API", r.status, await r.text());
  return r.ok;
}

const sendText = (to, body) => wa({ to, type: "text", text: { body, preview_url: false } });
const sendInteractive = (to, interactive) => wa({ to, type: "interactive", interactive });
const sendMenu = (to) => sendInteractive(to, MENU);

async function sendButtons(to, text, buttons) {
  // Un mensaje con botones acepta hasta 1.024 caracteres: si el texto es más largo, va aparte.
  if (text.length > 1024) {
    await sendText(to, text);
    text = "¿Qué quieres hacer ahora?";
  }
  return sendInteractive(to, {
    type: "button",
    body: { text },
    action: { buttons: buttons.slice(0, 3).map((b) => ({ type: "reply", reply: { id: b.id, title: b.title.slice(0, 20) } })) },
  });
}

// ---------- Almacenamiento opcional (Upstash Redis por REST) ----------
const KV_URL = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function kv(...cmd) {
  if (!KV_URL() || !KV_TOKEN()) return undefined; // sin Redis: undefined (distinto de null = "no existe")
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

const pause = (wa_id, hours = PAUSA_HORAS) => kv("SET", `wa:pause:${wa_id}`, "1", "EX", String(hours * 3600));
const unpause = (wa_id) => kv("DEL", `wa:pause:${wa_id}`);
const isPaused = async (wa_id) => (await kv("GET", `wa:pause:${wa_id}`)) === "1";
// Meta puede reenviar el mismo evento: se procesa una sola vez si hay Redis.
const firstTime = async (msgId) => (await kv("SET", `wa:seen:${msgId}`, "1", "NX", "EX", "172800")) !== null;

async function saveLead(lead) {
  const row = { fecha: new Date().toISOString(), canal: "whatsapp", ...lead };
  await kv("LPUSH", "wa:leads", JSON.stringify(row));
  const hook = process.env.LEADS_WEBHOOK_URL;
  if (hook) {
    try {
      await fetch(hook, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(row) });
    } catch (e) {
      console.error("leads webhook", e);
    }
  }
}

async function notifyOwner(from, name, motivo, texto = "") {
  await saveLead({ wa_id: from, nombre: name || "", motivo, texto: texto.slice(0, 1000) });
  const owner = process.env.OWNER_WHATSAPP;
  if (!owner || owner === from) return;
  const resumen = `${name || "Sin nombre"} (+${from}) · ${motivo}${texto ? " · " + texto.slice(0, 300) : ""}`.replace(/\s*\n+\s*/g, " · ");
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
  // Texto libre solo llega si el número de David escribió al bot en las últimas 24 horas.
  return sendText(owner, `Nuevo contacto en el bot: ${resumen}`);
}

export function validSignature(raw, header) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret) return true; // sin secreto configurado no se puede validar (solo para pruebas)
  if (!header?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  const got = header.slice(7);
  return got.length === expected.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

// ---------- Enrutamiento de textos cortos (enlaces de la web e Instagram traen el texto prellenado) ----------
const SALUDOS = /^(hola|buen[oa]s?|buenas|hi|hello|men[uú]|inicio|empezar|info|informaci[oó]n)\b/i;
const RUTAS = [
  [/diagn[oó]stico/i, "dx"],
  [/agend|cita|reuni[oó]n|videollamada|s[aá]bado/i, "ag"],
  [/revisar (mi|el) resultado/i, "resultado"],
  [/herramienta|calculadora/i, "tools"],
  [/f[aá]brica|programa|c[aá]mara de comercio/i, "fabricas"],
  [/instagram|redes|contenido/i, "redes"],
  [/conferencia|taller|charla/i, "charlas"],
  [/productividad/i, "productividad"],
  [/venta|vender|comercial/i, "comercial"],
  [/hablar con (david|una persona)|asesor humano/i, "david"],
];

export function route(text) {
  if (!text) return "menu";
  if (text.length < 80) {
    if (/^(men[uú]|inicio)$/i.test(text)) return "menu";
    for (const [re, id] of RUTAS) if (re.test(text)) return id;
  }
  if (SALUDOS.test(text) && text.length < 40) return "saludo";
  if (text.length >= 40) return "solicitud";
  return "menu";
}

// ---------- Lógica del bot ----------
async function doAction(from, contact, id) {
  const fullName = contact?.profile?.name || "";

  if (id === "menu") return sendMenu(from);

  if (id === "dx") {
    const q = dxQuestion("");
    return q.kind === "list" ? sendInteractive(from, q.interactive) : sendButtons(from, q.text, q.buttons);
  }
  if (/^dx\d+$/.test(id)) {
    const answers = id.slice(2);
    if (answers.length > DX.length || [...answers].some((c, k) => +c >= DX[k].opts.length)) return sendMenu(from);
    if (answers.length < DX.length) {
      const q = dxQuestion(answers);
      return q.kind === "list" ? sendInteractive(from, q.interactive) : sendButtons(from, q.text, q.buttons);
    }
    const { text, resumen } = dxResult(answers);
    await sendButtons(from, text, [AG_BTN, DAVID_BTN, MENU_BTN]);
    return notifyOwner(from, fullName, resumen);
  }

  if (id === "ag") return sendInteractive(from, agendaMenu());
  if (/^ag\d$/.test(id) && AGENDA[+id[2]]) {
    return sendButtons(from, `${AGENDA[+id[2]][1]}.\n\n¿En qué franja prefieres?`,
      FRANJAS.map((f, i) => ({ id: `${id}f${i}`, title: f })));
  }
  if (/^ag\df\d$/.test(id) && AGENDA[+id[2]] && FRANJAS[+id[4]]) {
    const modalidad = AGENDA[+id[2]][1], franja = FRANJAS[+id[4]];
    const cal = process.env.CALENDAR_URL ? `\n\nSi prefieres, elige directamente el horario aquí: ${process.env.CALENDAR_URL}` : "";
    await sendButtons(from,
      `Solicitud registrada.\n\nModalidad: ${modalidad}\nFranja: ${franja}\n\n` +
      "David te confirma fecha y hora por este chat. Para llegar preparado, envíame en un mensaje: tu nombre, la empresa, el municipio y el tema que quieres trabajar." + cal,
      [MENU_BTN]);
    return notifyOwner(from, fullName, `quiere agendar: ${modalidad}, franja ${franja}`);
  }

  const r = RESPUESTAS[id];
  if (!r) return sendMenu(from);
  await sendButtons(from, r.text, r.buttons);
  if (r.pause) await pause(from);
  if (r.notify) await notifyOwner(from, fullName, r.notify);
}

export async function handleMessage(msg, contact) {
  const from = msg.from;
  const name = contact?.profile?.name?.split(" ")[0] || "";

  if (!(await firstTime(msg.id))) return;
  wa({ status: "read", message_id: msg.id }).catch(() => {});

  if (msg.type === "interactive") {
    const id = msg.interactive?.list_reply?.id || msg.interactive?.button_reply?.id || "menu";
    if (id === "menu") await unpause(from);
    return doAction(from, contact, id);
  }

  const text = (msg.text?.body || "").trim();
  const ruta = route(text);

  // Si David está conversando personalmente con este contacto, el bot calla salvo que pidan el menú.
  if (await isPaused(from)) {
    if (ruta !== "menu") return;
    await unpause(from);
  }

  if (ruta === "saludo") {
    await sendText(from, `Hola${name ? ", " + name : ""}. ` + BIENVENIDA);
    return sendMenu(from);
  }
  if (ruta === "solicitud") {
    await sendButtons(from,
      "Gracias. Recibí tu mensaje y David te responderá personalmente en este chat lo antes posible.",
      [AG_BTN, MENU_BTN]);
    await pause(from);
    return notifyOwner(from, contact?.profile?.name, "dejó una solicitud", text);
  }
  if (msg.type !== "text") {
    // Audios, imágenes o documentos: se avisa a David, el bot no los interpreta.
    await sendButtons(from, "Recibí tu archivo. David lo revisa y te responde por este chat.", [MENU_BTN]);
    await pause(from);
    return notifyOwner(from, contact?.profile?.name, `envió un mensaje de tipo ${msg.type}`);
  }
  return doAction(from, contact, ruta);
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
      // Coexistencia: lo que David escribe desde la app llega como eco; el bot se pausa en ese chat.
      if (change.field === "smb_message_echoes") {
        for (const e of v.message_echoes || []) if (e.to) tasks.push(pause(e.to));
        continue;
      }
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
