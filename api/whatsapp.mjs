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
  "¡Bienvenido(a)! Gracias por comunicarte con *David Arteaga®*, gerente comercial bancario, consultor empresarial y docente universitario.\n\n" +
  "Te puedo orientar en:\n" +
  "*1.* Banca comercial: productos del Banco Agrario para empresas y personas.\n" +
  "*2.* Asesoría empresarial: Fábricas de Productividad, gestión comercial y productividad laboral.\n" +
  "*3.* Conferencias y espacios académicos.\n\n" +
  "Será un gusto conocerte, entender tu necesidad y acompañarte con una solución.\n\n" +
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
        title: "1. Banca comercial",
        rows: [
          { id: "banca", title: "Banco Agrario", description: "Créditos y productos para empresas y personas" },
        ],
      },
      {
        title: "2. Asesoría empresarial",
        rows: [
          { id: "fabricas", title: "Fábricas Productividad", description: "Programa con la Cámara de Comercio (hasta 60 h)" },
          { id: "comercial", title: "Gestión comercial", description: "7 servicios: clientes, embudo, mercados e indicadores" },
          { id: "productividad", title: "Productividad laboral", description: "6 servicios: roles, cargas, incentivos y desempeño" },
          { id: "dx", title: "Diagnóstico rápido", description: "7 preguntas sobre ventas y productividad" },
          { id: "ag", title: "Agendar sesión", description: "Sábados presencial o videollamada de lunes a sábado" },
        ],
      },
      {
        title: "3. Más",
        rows: [
          { id: "charlas", title: "Conferencias", description: "Empresas, gremios y espacios académicos" },
          { id: "tools", title: "Herramientas gratis", description: "Calculadoras de ventas y productividad" },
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

// Portafolio (mismo orden que /catalogo/)
export const COMERCIAL = [
  "Cliente ideal y segmentación",
  "Modelo comercial y propuesta de valor",
  "Prospección y herramientas comerciales",
  "Embudo de ventas y ciclo comercial",
  "Fidelización, retención y venta cruzada",
  "Expansión a nuevos mercados",
  "Indicadores y tableros comerciales",
];
export const PRODUCTIVIDAD = [
  "Roles y estándares de desempeño",
  "Análisis de cargas laborales",
  "Polivalencia",
  "Estructura organizacional y liderazgo",
  "Compensación e incentivos",
  "Monitoreo y evaluación del desempeño",
];
// Banca: [grupo, nombre (máx. 24 caracteres para la lista), descripción corta (máx. 72), detalle].
// Solo información comercial general (hoja técnica Pyme del Banco Agrario, vigente desde 04/08/2025);
// sin códigos internos ni perfiles de riesgo. Todo sujeto a estudio y aprobación del banco.
export const TASA_PYME = "Tasa según el perfil del cliente, desde IBR + 4,9 % E.A.";
export const HORARIO_BANCO = "Atención en el banco: lunes a viernes, de 7:00 a. m. a 12:00 m. y de 2:00 p. m. a 5:00 p. m.";
export const NOTA_BANCO = "_Aplican términos y condiciones del Banco Agrario de Colombia. Todo crédito está sujeto a estudio y aprobación del banco; tasas, montos y plazos se confirman según el perfil del cliente._";
// Nota exigida por el manual de imagen de iNNpulsa (programa propio, aliado «operado por»).
export const NOTA_FPS = "_Fábricas de Productividad y Sostenibilidad es un programa del Ministerio de Comercio, Industria y Turismo e iNNpulsa Colombia, operado en Antioquia por la Cámara de Comercio de Medellín para Antioquia._";
export const BANCA = [
  ["Empresas", "Cupo de tesorería", "Liquidez de corto plazo para la operación, hasta 12 meses.",
    "Cupo para capital de trabajo de corto plazo.\n• Para: personas naturales y empresas de todos los sectores.\n• Monto: según capacidad de endeudamiento.\n• Plazo: hasta 12 meses.\n• Pagos: hasta semestrales. La renovación se pide antes del vencimiento."],
  ["Empresas", "Crédito para vehículos", "Carro nuevo o usado (máx. 5 años) y moto nueva, uso particular.",
    "Financia carros nuevos (gasolina, híbridos o eléctricos), carros usados de hasta 5 años y motos nuevas. No aplica para servicio público ni comercial.\n• Para: personas naturales de 22 a 70 años; independientes con mínimo 24 meses en su actividad.\n• Ingreso mínimo: 1 SMMLV para moto y 2 SMMLV para carro.\n• Monto: desde 2 SMMLV; automóvil hasta 250 SMMLV, camioneta o campero hasta 400 SMMLV, moto hasta 80 SMMLV.\n• Plazo: carro nuevo 12 a 84 meses, carro usado 12 a 60 meses, moto 12 a 72 meses.\n• Financiación de hasta el 100 % del vehículo según el perfil.\n• Garantía: prenda sobre el vehículo. Pagos mensuales."],
  ["Empresas", "Compra de cartera", "Trae a un solo crédito las deudas que tienes con otras entidades.",
    "Compra obligaciones que tengas con bancos vigilados por la Superintendencia Financiera o cooperativas vigiladas por la Supersolidaria.\n• Para: personas naturales y empresas de todos los sectores.\n• Monto: hasta el 100 % de los saldos, según capacidad de endeudamiento.\n• Plazo y periodo de gracia: según tu flujo de caja.\n• Requisito clave: obligaciones al día y con buen comportamiento de pago."],
  ["Vivienda", "Vivienda VIS", "Crédito hipotecario para vivienda de interés social.", ""],
  ["Vivienda", "Vivienda No VIS", "Crédito hipotecario para vivienda que no es de interés social.", ""],
  ["Vivienda", "Remodelación", "Financiación para mejorar o ampliar la vivienda.", ""],
  ["Personas", "Tarjetas de crédito", "Medio de pago para compras y gastos personales.", ""],
  ["Personas", "Libre destinación", "Crédito personal para el destino que elijas.", ""],
  ["Personas", "Libranza compra deudas", "Crédito con descuento por nómina para unificar obligaciones.", ""],
  ["Personas", "Libranza libre inversión", "Crédito con descuento por nómina para el proyecto que definas.", ""],
  ["Empresas", "Capital de trabajo", "Materia prima, insumos, inventarios y gastos de operación.",
    "Financia materia prima, insumos, inventarios y demás gastos de operación y funcionamiento.\n• Para: personas naturales y empresas de todos los sectores.\n• Monto: hasta el 100 % de la necesidad, según capacidad de endeudamiento.\n• Plazo: hasta 36 meses.\n• Pagos: mensuales, trimestrales o semestrales."],
  ["Empresas", "Inversión", "Maquinaria, vehículos, bodegas, locales y adecuaciones.",
    "Financia maquinaria y vehículos nuevos o usados, bodegas, locales, adecuación de instalaciones y otras inversiones para producir, comercializar o crecer.\n• Para: personas naturales y empresas de todos los sectores.\n• Monto: según estudio de crédito y capacidad de endeudamiento.\n• Plazo y periodo de gracia: según tu flujo de caja.\n• Pagos: mensuales, trimestrales o semestrales."],
  ["Empresas", "Crédito verde", "Proyectos de sostenibilidad ambiental y cambio climático.",
    "Financia proyectos de inversión que cuidan el medio ambiente o ayudan a mitigar y adaptarse al cambio climático (por ejemplo, reconversión o proyectos con certificación ambiental), según los criterios de crédito verde del banco.\n• Para: personas naturales y empresas de todos los sectores.\n• Monto: según estudio de crédito.\n• Plazo y periodo de gracia: según tu flujo de caja."],
  ["Empresas", "Compra cartera agro", "Deudas de actividades agropecuarias con otras entidades.",
    "Compra obligaciones que financiaron actividades agropecuarias en otros bancos o cooperativas.\n• Para: personas naturales y empresas.\n• Monto: hasta el 100 % de los saldos, según capacidad de endeudamiento.\n• Plazo: hasta 144 meses, ajustado a los ciclos de tu actividad.\n• Pagos: hasta semestrales, según tus cosechas o flujo de caja."],
  ["Empresas", "Cupo virtual", "Cupo rotativo para capital de trabajo, hasta 24 meses.",
    "Cupo de crédito para atender necesidades de capital de trabajo.\n• Para: personas naturales con establecimiento de comercio y empresas.\n• Monto: según capacidad de endeudamiento.\n• Plazo: hasta 24 meses.\n• Pagos: mensuales o trimestrales."],
  ["Empresas", "Cupo de cesantías", "Para que la empresa pague las cesantías de sus empleados.",
    "Cupo destinado exclusivamente al pago de cesantías en cualquier fondo de Colombia.\n• Para: empresas con más de 2 años e ingresos superiores a $5.000 millones en el último balance.\n• Plazo: hasta 12 meses, con pagos mensuales.\n• Desembolsos en enero y febrero."],
  ["Empresas", "Sobregiro", "Respaldo para pagar cheques por encima del saldo en cuenta.",
    "Cupo para pagar cheques por un valor superior al saldo de la cuenta corriente.\n• Para: personas naturales y empresas.\n• Monto: desde 2 SMMLV, según capacidad de pago.\n• Plazo de uso: hasta 30 días; vigencia del cupo hasta 1 año."],
];

export const BANCA_GRUPOS = [
  ["Empresas", "Empresas y pymes"],
  ["Vivienda", "Vivienda"],
  ["Personas", "Personas"],
];

function bancaMenu() {
  return {
    type: "button",
    body: { text: "Productos del *Banco Agrario de Colombia*, con más de 16 años de experiencia en la banca colombiana para orientarte.\n\n" + HORARIO_BANCO + "\n\n¿Para quién es el crédito?" },
    footer: { text: "Aplican términos y condiciones del banco" },
    action: { buttons: BANCA_GRUPOS.map(([, t], g) => ({ type: "reply", reply: { id: `bg${g}`, title: t } })) },
  };
}

function bancaGrupo(g) {
  const [grupo, titulo] = BANCA_GRUPOS[g];
  return {
    type: "list",
    header: { type: "text", text: titulo },
    body: { text: grupo === "Empresas"
      ? "Líneas de crédito del Banco Agrario para empresas, comerciantes y productores.\n\n" + TASA_PYME + "\n\n¿Cuál necesitas?"
      : "¿Cuál producto te interesa?" },
    footer: { text: "Aplican términos y condiciones del banco" },
    action: {
      button: "Ver productos",
      sections: [{
        title: titulo,
        rows: BANCA.map((b, i) => [b, i]).filter(([b]) => b[0] === grupo)
          .map(([b, i]) => ({ id: `b${i}`, title: b[1], description: b[2].slice(0, 72) })),
      }],
    },
  };
}

function bancaProducto(i) {
  const [grupo, nombre, desc, detalle] = BANCA[i];
  const tasa = grupo === "Empresas" && nombre !== "Crédito para vehículos" ? "\n• " + TASA_PYME : "";
  return (
    `*${nombre}* · Banco Agrario\n\n${detalle || desc}${tasa}\n\n` +
    "Para revisar tu caso, envíame en un solo mensaje:\n" +
    "• Nombre completo y ciudad\n" +
    "• Si es para empresa o persona natural, y tu actividad\n" +
    "• Monto aproximado que necesitas\n\n" +
    "David te responde personalmente con los requisitos y documentos.\n" +
    HORARIO_BANCO + "\n\n" +
    NOTA_BANCO
  );
}

const davidLink = (msg) => process.env.DAVID_WA
  ? "https://wa.me/" + process.env.DAVID_WA + "?text=" + encodeURIComponent(msg)
  : "";

const RESPUESTAS = {
  fabricas: {
    text:
      "*Fábricas de Productividad*\n\n" +
      "Asistencia técnica para empresas en los 32 departamentos.\n\n" +
      "• Hasta *60 horas* de asistencia técnica en tu empresa, con meta de mejorar al menos *8 %* un indicador.\n" +
      "• Aporte máximo de tu empresa: micro $1.410.000 (10 %), pequeña $2.820.000 (20 %), mediana $4.230.000 (30 %). El resto lo cubre el programa.\n\n" +
      "*Requisitos:* manufactura, agroindustria (sin agricultura) o servicios; 2 años de operación; 4 personas o más; matrícula al día; autodiagnóstico de 49,5 o más; máximo 3 participaciones.\n\n" +
      "*Pasos:* te postulas en línea, la Cámara te asigna un gestor y tu empresa elige su extensionista. Yo atiendo *Gestión Comercial* y *Productividad Laboral*.\n\n" +
      "Más información: " + SITE + "/fabricas-de-productividad/\n" +
      "_Según los Términos V19.1 (nov. 2026); pueden cambiar._\n\n" +
      NOTA_FPS,
    buttons: [DX_BTN, AG_BTN, MENU_BTN],
  },
  comercial: {
    text:
      "*Gestión comercial*\n\n" +
      "Siete servicios sobre lo que mueve tus ingresos:\n" +
      COMERCIAL.map((x, i) => `${i + 1}. ${x}`).join("\n") + "\n\n" +
      "Primero medimos la línea base y después ejecutamos. Así sabes qué funcionó.\n\n" +
      "Portafolio completo: " + SITE + "/catalogo/#comercial\n" +
      "Prueba gratis: " + T("tasa-conversion-clientes"),
    buttons: [DX_BTN, AG_BTN, MENU_BTN],
  },
  productividad: {
    text:
      "*Productividad laboral*\n\n" +
      "Tener a la gente ocupada no significa ser productivo. Seis servicios:\n" +
      PRODUCTIVIDAD.map((x, i) => `${i + 1}. ${x}`).join("\n") + "\n\n" +
      "El objetivo es producir mejor con los recursos que ya tienes.\n\n" +
      "Portafolio completo: " + SITE + "/catalogo/#productividad\n" +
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
      "• Facebook: https://www.facebook.com/profile.php?id=100064332162647\n" +
      "• Web: " + SITE + "\n" +
      "• Portafolio: " + SITE + "/catalogo/\n\n" +
      "Todo en un solo lugar: " + SITE + "/enlaces/\n\n" +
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
  ["Videollamada 2 h", "Videollamada de 2 horas, lunes a sábado hasta 8 p. m."],
];
const FRANJAS = ["Mañana", "Tarde", "Me da igual"];

function agendaMenu() {
  return {
    type: "list",
    body: { text: "*Agendar sesión*\n\nAtiendo los sábados de 6 a. m. a 6 p. m. de forma presencial, y por videollamada de 2 horas de lunes a sábado, con cita hasta las 8 p. m., para que tu operación no se detenga.\n\n¿Qué modalidad prefieres?" },
    action: {
      button: "Elegir modalidad",
      sections: [{ title: "Modalidad", rows: AGENDA.map(([t, d], i) => ({ id: `ag${i}`, title: t, description: d })) }],
    },
  };
}

// ---------- Utilidades de WhatsApp ----------
// Desde 2026 Meta puede ocultar el número del cliente (usuarios con nombre de usuario)
// y enviar solo su BSUID (p. ej. "CO.1234..."). A un BSUID se le escribe con "recipient", no con "to".
export function destino(payload) {
  if (payload.to && !/^\d+$/.test(String(payload.to))) {
    const { to, ...rest } = payload;
    return { ...rest, recipient_type: "individual", recipient: to };
  }
  return payload;
}

async function wa(payload) {
  payload = destino(payload);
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
  const resumen = `${name || "Sin nombre"} (${/^\d+$/.test(from) ? "+" + from : "usuario de WhatsApp sin número visible"}) · ${motivo}${texto ? " · " + texto.slice(0, 300) : ""}`.replace(/\s*\n+\s*/g, " · ");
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
  [/banco|banca|cr[eé]dito|tarjeta|libranza|vivienda|hipotec|tesorer[ií]a|compra de cartera/i, "banca"],
  [/instagram|redes|contenido/i, "redes"],
  [/conferencia|taller|charla/i, "charlas"],
  [/productividad/i, "productividad"],
  [/venta|vender|comercial/i, "comercial"],
  [/hablar con (david|una persona)|asesor humano/i, "david"],
];

const norm = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// Enlaces «Consultar» del portafolio: «Hola David, quiero información sobre <servicio o producto>».
function rutaPortafolio(text) {
  const m = norm(text).match(/quiero informacion sobre (.+)$/);
  if (!m) return null;
  const t = m[1];
  const sinNombre = (n) => norm(n).replace(/^credito (de |para )?/, "");
  const banca = BANCA.findIndex(([, n]) => t.startsWith(sinNombre(n)) || t.includes(sinNombre(n)));
  if (/banco agrario/.test(t) && banca >= 0) return `b${banca}`;
  if (/banco agrario/.test(t)) {
    if (/obligaciones/.test(t)) return `b${BANCA.findIndex((b) => b[1] === "Libranza compra deudas")}`;
    if (/libranza/.test(t)) return `b${BANCA.findIndex((b) => b[1] === "Libranza libre inversión")}`;
    return "banca";
  }
  if (COMERCIAL.some((n) => t.startsWith(norm(n)))) return "comercial";
  if (PRODUCTIVIDAD.some((n) => t.startsWith(norm(n)))) return "productividad";
  return null;
}

export function route(text) {
  if (!text) return "menu";
  const p = rutaPortafolio(text);
  if (p) return p;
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

  if (id === "banca") return sendInteractive(from, bancaMenu());
  if (/^bg\d$/.test(id) && BANCA_GRUPOS[+id[2]]) return sendInteractive(from, bancaGrupo(+id[2]));
  if (/^b\d{1,2}$/.test(id) && BANCA[+id.slice(1)]) {
    const i = +id.slice(1);
    await sendButtons(from, bancaProducto(i), [DAVID_BTN, MENU_BTN]);
    return notifyOwner(from, fullName, `consulta de banca: ${BANCA[i][1]}`);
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
  const from = msg.from || msg.from_user_id || contact?.wa_id || contact?.user_id;
  if (!from) return console.error("bot: mensaje sin remitente", Object.keys(msg));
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
    // Flujo pedido por David: primero el bot, después él en su WhatsApp (DAVID_WA) con el contexto prellenado.
    const link = davidLink("Hola David, vengo del asistente. " + text.slice(0, 300));
    await sendButtons(from,
      link
        ? "Gracias, ya tengo tus datos y le avisé a David. Para continuar con él personalmente, escríbele aquí (el mensaje ya va listo):\n\n" + link
        : "Gracias. Recibí tu mensaje y David te responderá personalmente en este chat lo antes posible.",
      [AG_BTN, MENU_BTN]);
    await pause(from);
    return notifyOwner(from, contact?.profile?.name, "dejó una solicitud", text);
  }
  if (msg.type !== "text") {
    // Audios, imágenes o documentos: se avisa a David, el bot no los interpreta.
    const link = davidLink("Hola David, te envío un archivo que mandé al asistente.");
    await sendButtons(from,
      link
        ? "Recibí tu mensaje. Los audios, fotos y documentos los revisa David personalmente; envíaselos a su WhatsApp:\n\n" + link
        : "Recibí tu archivo. David lo revisa personalmente y te responde por este chat.",
      [MENU_BTN]);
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
        for (const e of v.message_echoes || []) if (e.to || e.to_user_id) tasks.push(pause(e.to || e.to_user_id));
        continue;
      }
      if (change.field !== "messages") continue;
      for (const msg of v.messages || []) {
        const contact = (v.contacts || []).find((c) =>
          (msg.from && c.wa_id === msg.from) || (msg.from_user_id && c.user_id === msg.from_user_id));
        tasks.push(handleMessage(msg, contact).catch((e) => console.error("bot", e)));
      }
    }
  }
  await Promise.all(tasks);
  return new Response("OK", { status: 200 });
}
