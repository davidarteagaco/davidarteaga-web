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
//   PANEL_CLAVE             Clave para ver el panel de contactos en davidarteaga.co/contactos/
//   KV_REST_API_URL + KV_REST_API_TOKEN (o UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN)
//                           (opcional) Redis de Upstash desde el Marketplace de Vercel: guarda contactos,
//                           evita respuestas duplicadas y pausa el bot cuando David conversa personalmente.

import crypto from "node:crypto";

const GRAPH = "https://graph.facebook.com/v23.0";
const SITE = "https://www.davidarteaga.co";
// Video corto de marca al entrar a cada bloque (cabecera de video de WhatsApp: MP4 H.264 + AAC, menos de 16 MB).
// Para cambiar un video, reemplaza el archivo en media/ o apunta aquí a otro MP4.
const VIDEOS = {
  banca: "media/videos/credito-banco-agrario.mp4",
  fabricas: "media/videos/asesoria-fabricas.mp4",
  comercial: "media/bot/comercial.mp4",
  productividad: "media/bot/productividad.mp4",
};
export const VIDEO = (n) => (VIDEOS[n] ? `${SITE}/${VIDEOS[n]}` : null);
const cabecera = (n, conVideo) =>
  conVideo && VIDEO(n) ? { type: "video", video: { link: VIDEO(n) } } : { type: "image", image: { link: IMG(n) } };
const PAUSA_HORAS = 12; // tiempo que el bot calla en un chat cuando David responde personalmente

// ---------- Contenido ----------
// Tono: cercano, frases cortas, sin listas numeradas. Embudo: información completa y documentos primero; David, si queda una duda.
const POLITICA = "_Tus datos se usan solo para responderte: davidarteaga.co/politica-de-datos_";

export const saludo = (nombre = "") =>
  `Hola${nombre ? ", " + nombre : ""} 👋 Soy el asistente de *David Arteaga®*.\n\n` +
  "Te ayudo con créditos del Banco Agrario, con Fábricas de Productividad y con asesoría para que tu empresa venda más y produzca mejor.\n\n" +
  "Te doy la información completa y, si te queda una duda, te paso con David.\n\n" + POLITICA;


const MENU_BTN = { id: "menu", title: "📋 Inicio" };
const MENU_INICIO = MENU_BTN;
const DX_BTN = { id: "dx", title: "📊 Test rápido" };
const AG_BTN = { id: "ag", title: "📅 Agendar una cita" };
const DAVID_BTN = { id: "david", title: "💬 Hablar con David" };

const T = (slug) => `${SITE}/finanzas/${slug}/`;
// Tarjetas de marca (1200×628, JPG) para la cabecera de los mensajes con botones.
const IMG = (n) => `${SITE}/media/bot/${n}.jpg`;

// Portafolio de servicios (mismos nombres que /catalogo/, porque los enlaces de la web los traen escritos).
// [nombre, título corto (≤24), necesidad (≤72), qué hacemos, lo que te queda]
export const SERVICIOS_COMERCIAL = [
  ["Cliente ideal y segmentación", "Cliente ideal", "¿Le vendes a todos y no sabes quién te deja ganancia?",
    "Identificamos qué clientes hacen crecer tu empresa y a qué segmentos te conviene dirigirte.", "el perfil de tu cliente ideal y tus segmentos con criterios de rentabilidad"],
  ["Modelo comercial y propuesta de valor", "Propuesta de valor", "¿Tus clientes no ven por qué comprarte a ti?",
    "Ordenamos tu propuesta de valor, los canales para llegar al cliente y el proceso de venta.", "una propuesta de valor por segmento y un proceso comercial claro"],
  ["Prospección y herramientas comerciales", "Prospección", "¿Te faltan clientes nuevos y no sabes dónde buscarlos?",
    "Te dejamos un método para encontrar y contactar clientes nuevos, con herramientas que el equipo usa cada día.", "una estrategia de prospección, guiones y formatos de seguimiento"],
  ["Embudo de ventas y ciclo comercial", "Embudo de ventas", "¿Cotizas mucho y cierras poco?",
    "Medimos cuántos prospectos terminan comprando y en qué etapa se pierden las oportunidades.", "las etapas de tu embudo y tu tasa de conversión con línea base"],
  ["Fidelización, retención y venta cruzada", "Fidelización", "¿Tus clientes compran una vez y no vuelven?",
    "Diseñamos acciones para que tus clientes vuelvan, compren más seguido y conozcan más de tu portafolio.", "un plan de fidelización y una estrategia de venta cruzada"],
  ["Expansión a nuevos mercados", "Nuevos mercados", "¿Quieres vender en otras ciudades o a otro tipo de cliente?",
    "Te acompañamos a priorizar zonas o segmentos nuevos y a preparar la entrada.", "los mercados priorizados y un plan de entrada"],
  ["Indicadores y tableros comerciales", "Indicadores de ventas", "¿Decides las ventas por intuición y no con datos?",
    "Armamos un tablero sencillo para decidir cada semana con datos de ventas, clientes y conversión.", "las fichas de tus indicadores y un tablero de seguimiento"],
];
export const SERVICIOS_PRODUCTIVIDAD = [
  ["Roles y estándares de desempeño", "Roles y estándares", "¿No está claro qué le toca a cada quien ni cómo se mide?",
    "Definimos responsabilidades y estándares por cargo, y entrenamos a las personas para cumplirlos.", "funciones y estándares por cargo, con entrenamiento aplicado"],
  ["Análisis de cargas laborales", "Cargas de trabajo", "¿Unos trabajan de más y otros de menos?",
    "Medimos cómo se reparte el trabajo y cuánto tiempo se va en tareas que no son del cargo.", "un mapa de cargas por cargo y la medición del tiempo que no aporta"],
  ["Polivalencia", "Polivalencia", "¿Si alguien falta, la operación se detiene?",
    "Preparamos a las personas para cubrir más de una función, para que la operación no dependa de una sola.", "una matriz de polivalencia y un plan de entrenamiento cruzado"],
  ["Estructura organizacional y liderazgo", "Estructura y liderazgo", "¿No está claro quién decide y a quién se reporta?",
    "Precisamos quién responde por qué y a quién reporta, con rutinas de liderazgo concretas.", "una estructura clara y rutinas de seguimiento para los líderes"],
  ["Compensación e incentivos", "Incentivos", "¿Pagas bonos que no se notan en los resultados?",
    "Diseñamos incentivos ligados a resultados medibles y acordes con la realidad de tu empresa.", "un esquema de incentivos con metas asociadas"],
  ["Monitoreo y evaluación del desempeño", "Evaluación de desempeño", "¿No sabes cuánto rinde cada persona del equipo?",
    "Hacemos seguimiento periódico con indicadores y retroalimentación a cada persona.", "la línea base de productividad laboral y una evaluación con retroalimentación"],
];
export const COMERCIAL = SERVICIOS_COMERCIAL.map((s) => s[0]);
export const PRODUCTIVIDAD = SERVICIOS_PRODUCTIVIDAD.map((s) => s[0]);

function serviciosLista(tipo) {
  const com = tipo === "c";
  const lista = com ? SERVICIOS_COMERCIAL : SERVICIOS_PRODUCTIVIDAD;
  return {
    type: "list",
    header: { type: "text", text: com ? "Vender más" : "Producir mejor" },
    body: {
      text: com
        ? "Trabajamos sobre lo que mueve tus ventas. Primero medimos cómo estás y después ejecutamos, para que sepas qué funcionó.\n\n¿Cuál de estas situaciones se parece a la tuya?"
        : "Tener a la gente ocupada no siempre significa ser productivo. La idea es producir mejor con el equipo que ya tienes.\n\n¿Cuál de estas situaciones se parece a la tuya?",
    },
    footer: { text: "Dentro de Fábricas o como asesoría particular" },
    action: {
      button: "Ver servicios",
      sections: [{ title: com ? "Gestión comercial" : "Productividad laboral",
        rows: lista.map(([, t, d], i) => ({ id: `${tipo}${i}`, title: t, description: d })) }],
    },
  };
}

function servicioDetalle(tipo, i) {
  const [nombre, , necesidad, que, queda] = (tipo === "c" ? SERVICIOS_COMERCIAL : SERVICIOS_PRODUCTIVIDAD)[i];
  return (
    `*${nombre}*\n\n${necesidad}\n\n${que}\n\n✅ Te queda: ${queda}.\n\n` +
    "Se puede hacer dentro de Fábricas de Productividad, con buena parte del costo cubierto por el programa, o como asesoría particular. En los dos casos medimos antes y después.\n\n" +
    "📅 El siguiente paso es una cita de diagnóstico sin costo: sábados presencial o videollamada de lunes a viernes de 6 a 8 p. m."
  );
}

// Banca: [grupo, nombre (≤24), necesidad (≤72), detalle].
// Información comercial general autorizada por David (hoja técnica Pyme del Banco Agrario, vigente desde 04/08/2025);
// sin códigos internos ni perfiles de riesgo. Todo sujeto a estudio y aprobación del banco.
export const TASA_PYME = "Tasa según el perfil del cliente, desde IBR + 4,9 % E.A.";
export const HORARIO_BANCO = "Atención en el banco: lunes a viernes, de 7:00 a. m. a 12:00 m. y de 2:00 p. m. a 5:00 p. m.";
export const NOTA_BANCO = "_Aplican términos y condiciones del Banco Agrario de Colombia. Todo crédito está sujeto a estudio y aprobación del banco; tasas, montos y plazos se confirman según el perfil del cliente._";
// Nota exigida por el manual de imagen de iNNpulsa (programa propio, aliado «operado por»).
export const NOTA_FPS = "_Fábricas de Productividad y Sostenibilidad es un programa del Ministerio de Comercio, Industria y Turismo e iNNpulsa Colombia, operado en Antioquia por la Cámara de Comercio de Medellín para Antioquia._";
// [grupo, nombre (≤24), necesidad (≤72), condiciones]. Condiciones vacías: David las confirma según el perfil.
export const BANCA = [
  ["Empresas", "Cupo de tesorería", "¿Necesitas liquidez rápida para la operación? Hasta 12 meses.", { que: "Cupo para capital de trabajo de corto plazo.", para: "personas naturales y empresas de todos los sectores", monto: "según tu capacidad de endeudamiento", plazo: "hasta 12 meses", tasa: "desde IBR + 4,9 % E.A., según el perfil del cliente", garantia: "la define el banco en el estudio de crédito; en empresas, los socios firman como deudores solidarios", pagos: "hasta semestrales", nota: "La renovación se pide antes del vencimiento." }],
  ["Empresas", "Crédito para vehículos", "¿Quieres carro o moto? Nuevo o usado de hasta 5 años.", { que: "Financia carros nuevos (gasolina, híbridos o eléctricos), carros usados de hasta 5 años y motos nuevas, de uso particular. No aplica para servicio público ni comercial.", para: "personas naturales de 22 a 70 años; independientes con 24 meses o más en su actividad. Ingreso mínimo: 1 SMMLV para moto y 2 SMMLV para carro", monto: "desde 2 SMMLV; automóvil hasta 250 SMMLV, camioneta o campero hasta 400 SMMLV y moto hasta 80 SMMLV; hasta el 100 % del vehículo según tu perfil", plazo: "carro nuevo de 12 a 84 meses, carro usado de 12 a 60 meses y moto de 12 a 72 meses", tasa: "según el perfil del cliente", garantia: "prenda sobre el vehículo", pagos: "mensuales", nota: "" }],
  ["Empresas", "Compra de cartera", "¿Pagas varias deudas en otros bancos? Únelas en una sola.", { que: "Compra las deudas que tengas con bancos vigilados por la Superintendencia Financiera o cooperativas vigiladas por la Supersolidaria.", para: "personas naturales y empresas de todos los sectores", monto: "hasta el 100 % de los saldos, según tu capacidad de endeudamiento", plazo: "según tu flujo de caja, con posible periodo de gracia", tasa: "desde IBR + 4,9 % E.A., según el perfil del cliente", garantia: "la define el banco en el estudio de crédito; en empresas, los socios firman como deudores solidarios", pagos: "según tu flujo de caja", nota: "Las deudas deben estar al día y con buen comportamiento de pago." }],
  ["Vivienda", "Vivienda VIS", "¿Vas a comprar vivienda de interés social?", { que: "", para: "", monto: "", plazo: "", tasa: "", garantia: "", pagos: "", nota: "" }],
  ["Vivienda", "Vivienda No VIS", "¿Vas a comprar vivienda que no es de interés social?", { que: "", para: "", monto: "", plazo: "", tasa: "", garantia: "", pagos: "", nota: "" }],
  ["Vivienda", "Remodelación", "¿Quieres mejorar o ampliar tu casa?", { que: "", para: "", monto: "", plazo: "", tasa: "", garantia: "", pagos: "", nota: "" }],
  ["Personas", "Tarjetas de crédito", "Para tus compras y gastos personales.", { que: "", para: "", monto: "", plazo: "", tasa: "", garantia: "", pagos: "", nota: "" }],
  ["Personas", "Libre destinación", "Un crédito personal para lo que decidas.", { que: "", para: "", monto: "", plazo: "", tasa: "", garantia: "", pagos: "", nota: "" }],
  ["Personas", "Libranza compra deudas", "Une tus deudas con descuento por nómina.", { que: "", para: "", monto: "", plazo: "", tasa: "", garantia: "", pagos: "", nota: "" }],
  ["Personas", "Libranza libre inversión", "Crédito con descuento por nómina para tu proyecto.", { que: "", para: "", monto: "", plazo: "", tasa: "", garantia: "", pagos: "", nota: "" }],
  ["Empresas", "Capital de trabajo", "¿Necesitas comprar inventario, insumos o materia prima?", { que: "Financia materia prima, insumos, inventarios y demás gastos de operación.", para: "personas naturales y empresas de todos los sectores", monto: "hasta el 100 % de la necesidad, según tu capacidad de endeudamiento", plazo: "hasta 36 meses", tasa: "desde IBR + 4,9 % E.A., según el perfil del cliente", garantia: "la define el banco en el estudio de crédito; en empresas, los socios firman como deudores solidarios", pagos: "mensuales, trimestrales o semestrales", nota: "" }],
  ["Empresas", "Inversión", "¿Vas a comprar maquinaria, un local o adecuar tu negocio?", { que: "Financia maquinaria y vehículos nuevos o usados, bodegas, locales, adecuaciones y otras inversiones para producir, vender o crecer.", para: "personas naturales y empresas de todos los sectores", monto: "según el estudio de crédito y tu capacidad de endeudamiento", plazo: "según tu flujo de caja, con posible periodo de gracia", tasa: "desde IBR + 4,9 % E.A., según el perfil del cliente", garantia: "la define el banco en el estudio de crédito; en empresas, los socios firman como deudores solidarios", pagos: "mensuales, trimestrales o semestrales", nota: "" }],
  ["Empresas", "Crédito verde", "¿Tu proyecto cuida el medio ambiente? Tiene línea propia.", { que: "Financia proyectos que cuidan el medio ambiente o ayudan a adaptarse al cambio climático (por ejemplo, reconversión o proyectos con certificación ambiental), según los criterios de crédito verde del banco.", para: "personas naturales y empresas de todos los sectores", monto: "según el estudio de crédito", plazo: "según tu flujo de caja, con posible periodo de gracia", tasa: "desde IBR + 4,9 % E.A., según el perfil del cliente", garantia: "la define el banco en el estudio de crédito; en empresas, los socios firman como deudores solidarios", pagos: "según tu flujo de caja", nota: "" }],
  ["Empresas", "Compra cartera agro", "¿Tienes deudas del campo en otras entidades? Hasta 144 meses.", { que: "Compra deudas que financiaron actividades agropecuarias en otros bancos o cooperativas.", para: "personas naturales y empresas", monto: "hasta el 100 % de los saldos, según tu capacidad de endeudamiento", plazo: "hasta 144 meses, ajustado a los ciclos de tu actividad", tasa: "desde IBR + 4,9 % E.A., según el perfil del cliente", garantia: "la define el banco en el estudio de crédito; en empresas, los socios firman como deudores solidarios", pagos: "hasta semestrales, según tus cosechas o flujo de caja", nota: "" }],
  ["Empresas", "Cupo virtual", "Un cupo rotativo para el día a día del negocio, hasta 24 meses.", { que: "Cupo de crédito para capital de trabajo.", para: "personas naturales con establecimiento de comercio y empresas", monto: "según tu capacidad de endeudamiento", plazo: "hasta 24 meses", tasa: "desde IBR + 4,9 % E.A., según el perfil del cliente", garantia: "la define el banco en el estudio de crédito; en empresas, los socios firman como deudores solidarios", pagos: "mensuales o trimestrales", nota: "" }],
  ["Empresas", "Cupo de cesantías", "¿Se acerca el pago de cesantías de tus empleados?", { que: "Cupo solo para pagar las cesantías de tus empleados en cualquier fondo de Colombia. Los desembolsos son en enero y febrero.", para: "empresas con más de 2 años e ingresos superiores a $5.000 millones en el último balance", monto: "según el estudio de crédito", plazo: "hasta 12 meses", tasa: "desde IBR + 4,9 % E.A., según el perfil del cliente", garantia: "la define el banco en el estudio de crédito; en empresas, los socios firman como deudores solidarios", pagos: "mensuales", nota: "" }],
  ["Empresas", "Sobregiro", "Respaldo para pagar cheques por encima del saldo en la cuenta.", { que: "Cupo para pagar cheques por un valor mayor al saldo de tu cuenta corriente.", para: "personas naturales y empresas con cuenta corriente", monto: "desde 2 SMMLV, según tu capacidad de pago", plazo: "uso hasta 30 días; el cupo tiene vigencia de 1 año", tasa: "desde IBR + 4,9 % E.A., según el perfil del cliente", garantia: "la define el banco en el estudio de crédito; en empresas, los socios firman como deudores solidarios", pagos: "al cubrir el sobregiro", nota: "" }],
];

// Grupos que se muestran como listas. Pyme va primero y en el orden en que más se consulta.
export const BANCA_GRUPOS = [
  ["Pymes", ["Capital de trabajo", "Inversión", "Cupo de tesorería", "Cupo virtual", "Compra de cartera", "Compra cartera agro", "Crédito verde", "Cupo de cesantías", "Sobregiro"]],
  ["Personas naturales", ["Vivienda VIS", "Vivienda No VIS", "Remodelación", "Crédito para vehículos", "Libre destinación", "Libranza libre inversión", "Libranza compra deudas", "Tarjetas de crédito"]],
];
// Docencia: asignaturas certificadas por el ITM (Facultad de Ciencias Económicas y Administrativas), ofrecidas como conferencia o taller.
// [nombre, enfoque, descripción]. Mismo texto de la sección Docencia de la web.
export const DOCENCIA = [
  ["Conferencias y talleres", "Que tu equipo aplique lo que aprende", "Conferencias y talleres prácticos en ventas, productividad, liderazgo, indicadores e inteligencia artificial aplicada, para empresas, gremios y universidades."],
  ["Matemáticas Financieras", "Decidir un crédito con números", "Comparar tasas, plazos y cuotas para saber cuánto te cuesta de verdad el dinero y qué financiación le conviene a tu empresa."],
  ["Administración Financiera", "Flujo de caja y capital de trabajo", "Anticipar cuándo entra y sale el dinero, cuánto necesitas para operar y cómo evitar quedarte sin liquidez aunque vendas bien."],
  ["Costos y Presupuestos", "Saber qué producto sí deja margen", "Costear por producto o servicio, fijar precios con criterio y construir un presupuesto comercial que se pueda cumplir."],
  ["Riesgo de Crédito y Operacional", "Vender a crédito con control", "Definir a quién darle plazo, con qué cupo y cómo cobrar, y detectar las fallas de proceso que te cuestan dinero cada mes."],
  ["Gerencia de Proyectos", "Planes que sí se ejecutan", "Convertir una idea de mejora en un plan con alcance, cronograma, responsables y entregables, y evaluar si una inversión vale la pena."],
  ["Valoración de Empresas", "Cuánto vale tu negocio", "Entender qué decisiones aumentan el valor de tu empresa y preparar los números antes de buscar socios, crédito o inversión."],
];

// Los tres paquetes del catálogo, en este orden en la web, el bot y Meta.
export const PAQUETES = [
  { id: "consultoria", titulo: "Consultoría empresarial", boton: "💼 Consultoría" },
  { id: "gerencia", titulo: "Gerencia bancaria", boton: "🏦 Gerencia bancaria" },
  { id: "docencia", titulo: "Docencia", boton: "🎓 Docencia" },
];
const slugCat = (x) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
// Secciones de cada paquete con los ids de producto del catálogo de Meta (catalogo/feed.csv).
export function seccionesPaquete(id) {
  if (id === "consultoria") return [
    { title: "Fábricas de Productividad", ids: ["fps-comercial", "fps-productividad"] },
    { title: "Gestión Comercial", ids: SERVICIOS_COMERCIAL.map((_, i) => `c0${i + 1}`) },
    { title: "Productividad Laboral", ids: SERVICIOS_PRODUCTIVIDAD.map((_, i) => `p0${i + 1}`) },
  ];
  if (id === "gerencia") return BANCA_GRUPOS.map(([g, ns]) => ({ title: g, ids: ns.map((n) => `b-${slugCat(n)}`) }));
  if (id === "docencia") return [{ title: "Docencia ITM", ids: DOCENCIA.map(([n]) => `doc-${slugCat(n)}`) }];
  return [];
}

const bancaIdx = (nombre) => BANCA.findIndex((b) => b[1] === nombre);
const grupoDe = (i) => BANCA_GRUPOS.findIndex(([, ns]) => ns.includes(BANCA[i][1]));

function bancaMenu() {
  return {
    type: "button",
    header: cabecera("banca", true),
    body: { text: "*Banco Agrario de Colombia*\n\nTenemos líneas de crédito a la medida de tus necesidades, para tu negocio o para ti. Te cuento el monto, el plazo, la tasa, la garantía y los documentos de cada una.\n\n🕗 " + HORARIO_BANCO + "\n\n¿Para quién es el crédito?" },
    footer: { text: "Aplican términos y condiciones del banco" },
    action: { buttons: [
      { type: "reply", reply: { id: "bg0", title: "🏢 Pymes" } },
      { type: "reply", reply: { id: "bg1", title: "👤 Personas" } },
      { type: "reply", reply: { id: "menu", title: "⬅️ Inicio" } },
    ] },
  };
}

function bancaGrupo(g) {
  const [titulo, nombres] = BANCA_GRUPOS[g];
  return {
    type: "list",
    header: { type: "text", text: titulo },
    body: { text: g === 0
      ? "Créditos para negocios y empresas de todos los sectores, desde los que venden $50 millones al año.\n\n" + TASA_PYME + "\n\n¿Qué necesitas financiar?"
      : "Créditos para tu casa, tu vehículo y tus proyectos personales.\n\n¿Cuál te interesa?" },
    footer: { text: "Aplican términos y condiciones del banco" },
    action: {
      button: "Ver créditos",
      sections: [{ title: titulo, rows: nombres.map((n) => {
        const i = bancaIdx(n);
        return { id: `b${i}`, title: BANCA[i][1], description: BANCA[i][2] };
      }) }],
    },
  };
}

function bancaProducto(i) {
  const [, nombre, necesidad, c] = BANCA[i];
  const cond = c.monto
    ? `${c.que}\n\n💰 *Condiciones*\n• Monto: ${c.monto}.\n• Plazo: ${c.plazo}.\n• Tasa: ${c.tasa}.\n• Garantía: ${c.garantia}.\n• Pagos: ${c.pagos}.\n• Para: ${c.para}.` + (c.nota ? `\n${c.nota}` : "")
    : `${necesidad}\n\n💰 *Condiciones*\nMonto, plazo, tasa y garantía dependen de tu perfil. Revisa los documentos y te las confirmamos en el estudio.`;
  return (
    `🏦 *${nombre}* · Banco Agrario\n\n${cond}\n\n📝 Solicita tu crédito en línea: ${SOLICITUD_CREDITO}\n\n` + NOTA_BANCO
  );
}

// Documentos para crédito de empresas: lista dada por David (2026-12-02).
export const DOCS_EMPRESA = [
  "Declaración de renta 2025 y 2024",
  "Estados financieros a diciembre de 2025 y 2024, y a septiembre de 2026",
  "Declaraciones de IVA de 2026 y de 2025",
  "Certificado de Cámara de Comercio",
  "Composición accionaria",
  "Declaración de renta 2025 y 2024 de los socios, con sus anexos (los socios firman como deudores solidarios)",
];

// Personas naturales (dicho por David, 2026-12-02).
export const DOCS_ASALARIADO = ["Carta laboral", "Colillas de pago", "Declaración de renta 2025", "Certificado de ingresos y retenciones"];
export const DOCS_INDEPENDIENTE = ["Declaración de renta 2025", "Soportes de tus ingresos", "Registro de Cámara de Comercio, si tienes negocio"];

function bancaDocumentos(i) {
  const [grupo, nombre] = BANCA[i];
  const empresa = grupo === "Empresas" && nombre !== "Crédito para vehículos";
  const lista = empresa
    ? "Para empresas, el banco pide:\n" + DOCS_EMPRESA.map((d) => "• " + d).join("\n") + "\n\n" +
      "Si eres persona natural con negocio: declaración de renta 2025, soportes de ingresos y Cámara de Comercio.\n\n"
    : "*Si eres asalariado:*\n" + DOCS_ASALARIADO.map((d) => "• " + d).join("\n") + "\n\n" +
      "*Si eres independiente:*\n" + DOCS_INDEPENDIENTE.map((d) => "• " + d).join("\n") + "\n\n" +
      "En los dos casos lleva tu documento de identidad y cuéntanos el monto que necesitas.\n\n";
  return `📄 *Envíame la documentación · ${nombre}*\n\n` + lista +
    "📍 *Cómo entregarlos:* llévalos a la oficina del Banco Agrario en " + OFICINA_BANCO + ", donde te atendemos personalmente, o envíalos al correo " + CORREO_BANCO + " indicando el crédito que te interesa.\n\n" +
    "📝 También puedes iniciar la solicitud en línea: " + SOLICITUD_CREDITO + "\n\n" +
    "🕗 " + HORARIO_BANCO;
}

// Al pasar el cliente al WhatsApp de David, el mensaje lleva el origen para que David sepa de dónde llegó.
const davidLink = (msg, from) => process.env.DAVID_WA
  ? "https://wa.me/" + process.env.DAVID_WA + "?text=" + encodeURIComponent(msg + (from && ORIGEN.get(from) ? ` (Llegué por: ${ORIGEN.get(from)})` : ""))
  : "";

// «Tengo una duda»: después de leer la información, el cliente pasa a David con el tema ya escrito.
function dudaTexto(tema, from) {
  const link = davidLink(`Hola David, vengo del asistente. Tengo una duda sobre ${tema}.`, from);
  return link
    ? `Claro. Escríbele a David y él te resuelve la duda sobre ${tema} personalmente (el mensaje ya va escrito):\n\n${link}\n\nSi quieres seguir viendo opciones, escribe *menú*.`
    : `Claro. Le avisé a David y te responde personalmente por este chat sobre ${tema}.`;
}
const temaDuda = (id) => {
  const k = id.slice(1);
  if (k === "f") return "Fábricas de Productividad";
  if (/^b\d{1,2}$/.test(k) && BANCA[+k.slice(1)]) return BANCA[+k.slice(1)][1] + " del Banco Agrario";
  if (/^c\d$/.test(k) && SERVICIOS_COMERCIAL[+k[1]]) return SERVICIOS_COMERCIAL[+k[1]][0];
  if (/^p\d$/.test(k) && SERVICIOS_PRODUCTIVIDAD[+k[1]]) return SERVICIOS_PRODUCTIVIDAD[+k[1]][0];
  return null;
};
const dudaBtn = (k) => ({ id: "q" + k, title: "💬 Tengo una duda" });

// ---------- Navegación por bloques (pedido de David, 2026-12-02) ----------
// Inicio en tres bloques; después, dos nodos por nivel y un botón para volver. Liviano a la vista, completo en contenido.
const INSCRIPCION = "https://www.innpulsacolombia.com/portfolio/fabricas-de-productividad/";
export const CORREO_BANCO = "David.arteaga@bancoagrario.gov.co";
export const OFICINA_BANCO = "Calle 44 #84-11 (San Juan), barrio La América, Medellín";
// Enlace oficial de solicitud digital del Banco Agrario (referido de David, el mismo de la web).
export const SOLICITUD_CREDITO = "https://digital.bancoagrario.gov.co/api/campaigns/referral/becccfce-e436-49ed-a6e1-1389fb0f59ee";

function inicio(nombre = "", primera = false) {
  return {
    type: "button",
    header: { type: "image", image: { link: IMG("bienvenida") } },
    body: { text: primera ? saludo(nombre) : "¿En qué te ayudo? Elige un bloque o escríbeme lo que necesitas 👇" },
    footer: { text: "Vender más y producir mejor" },
    action: { buttons: [
      { type: "reply", reply: { id: "banca", title: "🏦 Banco Agrario" } },
      { type: "reply", reply: { id: "fabricas", title: "🏭 Fábricas" } },
      { type: "reply", reply: { id: "mas", title: "💼 Asesoría y más" } },
    ] },
  };
}

const MAS = {
  type: "list",
  header: { type: "text", text: "Asesoría y más" },
  body: { text: "Asesoría para tu empresa fuera del programa, conferencias y herramientas gratuitas.\n\n¿Qué te interesa?" },
  footer: { text: "David Arteaga® · davidarteaga.co" },
  action: {
    button: "Ver opciones",
    sections: [
      { title: "Para tu empresa", rows: [
        { id: "comercial", title: "📈 Vender más", description: "Clientes, embudo de ventas, fidelización e indicadores" },
        { id: "productividad", title: "⚙️ Producir mejor", description: "Roles, cargas de trabajo, incentivos y desempeño" },
        { id: "dx", title: "📊 Test rápido", description: "Siete preguntas para saber por dónde empezar en tu empresa" },
        { id: "ag", title: "📅 Agendar una cita", description: "Sábados presencial o videollamada L-V 6-8 p. m." },
      ] },
      { title: "Más", rows: [
        { id: "catalogo", title: "🛍️ Catálogo", description: "Todos los productos y servicios en un solo lugar" },
        { id: "charlas", title: "🎤 Conferencias", description: "Para empresas, gremios y universidades" },
        { id: "tools", title: "🧮 Herramientas gratis", description: "Calcula tus ventas y tu productividad en minutos" },
        { id: "redes", title: "📱 Redes y contenido", description: "Instagram, LinkedIn, YouTube y la web" },
        { id: "david", title: "💬 Hablar con David", description: "Si te queda una duda, te atiende personalmente" },
      ] },
    ],
  },
};

// Fábricas por línea (Ventas o Productividad Laboral). Separado por completo del Banco Agrario.
// Entrada de la línea → requisitos y diagnóstico gratis → cinco temas en orden → comenzar ya.
const TEMAS = ["En qué me ayuda", "Qué me promete", "Cómo se hace", "Qué voy a lograr", "Regístrate"];
const REQUISITOS_FPS =
  "✅ *Requisitos*\n" +
  "• Empresa de manufactura, agroindustria (no agricultura) o servicios\n" +
  "• 2 años o más de constituida y operando\n" +
  "• 4 personas o más vinculadas\n" +
  "• Matrícula mercantil al día\n" +
  "• Menos de 3 participaciones en el programa\n\n" +
  "🩺 *Diagnóstico gratis:* al inscribirte haces un autodiagnóstico en línea y la Cámara de Comercio te asigna un gestor que visita tu empresa y hace el diagnóstico, totalmente gratis.";
const LINEAS = {
  c: {
    nombre: "Ventas · Gestión Comercial", img: "comercial",
    intro: "Esta línea de Fábricas de Productividad ayuda a tu empresa a conseguir clientes, convertirlos y lograr que vuelvan.",
    temas: [
      "🤝 *¿En qué me ayuda?*\n\nA dejar de vender por intuición. Ordenamos cómo tu empresa consigue clientes, cómo los convierte y cómo hace que vuelvan.\n\nTe sirve si vendes, pero no sabes qué clientes te dejan ganancia, si cotizas mucho y cierras poco, o si tus clientes compran una vez y no regresan.",
      "🎯 *¿Qué me promete?*\n\nLa meta del programa es que tus ventas mejoren *al menos un 8 %* frente a la medición inicial.\n\nNo es una promesa vacía: se mide con los datos de tu empresa antes de empezar y al cerrar.\n\n_Es la meta del programa; el resultado depende de la ejecución en tu empresa._",
      "🛠️ *¿Cómo se hace?*\n\nHasta *60 horas* de trabajo con tu equipo, en visitas y sesiones durante varias semanas.\n\n• *Diagnóstico:* revisamos cómo vendes hoy y tomamos la línea base.\n• *Plan:* elegimos las mejoras con más impacto.\n• *Implementación:* segmentación de clientes, propuesta de valor, embudo de ventas, fidelización e indicadores, según lo que necesite tu empresa.\n• *Medición:* comparamos el antes y el después.",
      "🏆 *¿Qué voy a lograr?*\n\nUna empresa más organizada para vender:\n• Tu cliente ideal y tus segmentos definidos\n• Un embudo de ventas con etapas claras\n• Un tablero para decidir cada semana con datos\n\n📊 *Así se mide:* ventas (siempre), clientes rentables o tasa de conversión, y otros que apliquen, como el ticket promedio. Se toman el último mes completo antes de empezar y el último antes de cerrar.",
    ],
  },
  p: {
    nombre: "Productividad Laboral", img: "productividad",
    intro: "Esta línea de Fábricas de Productividad ayuda a tu empresa a producir mejor con el equipo que ya tiene.",
    temas: [
      "🤝 *¿En qué me ayuda?*\n\nA producir mejor con el equipo que ya tienes. Ordenamos quién hace qué, cómo se reparte el trabajo y cómo se mide el desempeño.\n\nTe sirve si la gente está ocupada pero los resultados no llegan, si unos trabajan de más y otros de menos, o si la operación se detiene cuando alguien falta.",
      "🎯 *¿Qué me promete?*\n\nLa meta del programa es que la productividad laboral mejore *al menos un 8 %* frente a la medición inicial.\n\nNo es una promesa vacía: se mide con los datos de tu empresa antes de empezar y al cerrar.\n\n_Es la meta del programa; el resultado depende de la ejecución en tu empresa._",
      "🛠️ *¿Cómo se hace?*\n\nHasta *60 horas* de trabajo con tu equipo, en visitas y sesiones durante varias semanas.\n\n• *Diagnóstico:* medimos cómo se trabaja hoy y tomamos la línea base.\n• *Plan:* elegimos las mejoras con más impacto.\n• *Implementación:* roles y estándares, cargas laborales, polivalencia, estructura y liderazgo, incentivos y evaluación del desempeño, según lo que necesite tu empresa.\n• *Medición:* comparamos el antes y el después.",
      "🏆 *¿Qué voy a lograr?*\n\nUna empresa más organizada para producir:\n• Roles y estándares claros por cargo\n• Cargas de trabajo equilibradas\n• Una forma de medir el desempeño de cada persona\n\n📊 *Así se mide:* productividad laboral (cuánto produce o vende cada trabajador, siempre) y el costo o la proporción del tiempo en tareas que no aportan. Se mide al empezar y al cerrar.",
    ],
  },
};
// Diagnóstico gratis: el cliente deja sus datos y David pide a la Cámara que lo contacte.
const diagnosticoGratis = (k) =>
  "🩺 *Solicita tu diagnóstico gratis*\n\n" +
  "El diagnóstico lo hace un gestor de la Cámara de Comercio de Medellín para Antioquia, sin costo para tu empresa.\n\n" +
  "Para solicitarlo:\n" +
  "• Regístrate en " + INSCRIPCION + "\n" +
  "• Escríbeme aquí, en un solo mensaje: nombre de la empresa, NIT, municipio y el nombre y cargo de quien atiende.\n\n" +
  `Con esos datos le pedimos a la Cámara que te contacte para agendar la visita de diagnóstico en ${k === "c" ? "Gestión Comercial" : "Productividad Laboral"}.\n\n` +
  NOTA_FPS;

const comenzarYa = (k) =>
  "📝 *Regístrate*\n\nEl primer paso es inscribir tu empresa en la página oficial de iNNpulsa Colombia, para todo el país:\n" + INSCRIPCION + "\n\n" +
  "En Antioquia, el programa lo opera la Cámara de Comercio de Medellín para Antioquia, que te asigna el gestor.\n\n" +
  `Después del diagnóstico, tu empresa elige su extensionista en la Base Nacional. Si quieres trabajar con David en ${k === "c" ? "Gestión Comercial" : "Productividad Laboral"}, puedes preseleccionarlo ahí.\n\n` +
  "💰 *Aporte de la empresa:* micro $1.410.000, pequeña $2.820.000 y mediana $4.230.000. El resto lo cubre el programa.\n\n" +
  NOTA_FPS;

function fabricasInicio() {
  return {
    type: "button",
    header: cabecera("fabricas", true),
    body: { text:
      "*Fábricas de Productividad*\n\n" +
      "Un programa para que tu empresa se organice, se modernice y gane más y mejor, con hasta 60 horas de acompañamiento experto y la meta de mejorar al menos un 8 %.\n\n" +
      "Tu empresa aporta solo una parte: desde $1.410.000 si es micro.\n\n¿Qué quieres mejorar?" },
    footer: { text: "Programa de MinCIT e iNNpulsa Colombia" },
    action: { buttons: [
      { type: "reply", reply: { id: "fci", title: "📈 Ventas" } },
      { type: "reply", reply: { id: "fpi", title: "⚙️ Productividad" } },
      { type: "reply", reply: { id: "menu", title: "⬅️ Inicio" } },
    ] },
  };
}

// Nodos de una línea: "i" entrada, "r" requisitos y diagnóstico, 0 a 4 temas (4 = comenzar ya).
export function fabricasTema(k, n) {
  const L = LINEAS[k];
  const volver = { id: "fabricas", title: "⬅️ Volver" };
  const ayuda = { id: `f${k}0`, title: "➡️ " + TEMAS[0] };
  const ya = { id: `f${k}4`, title: "📝 Regístrate" };
  if (n === "i") return { text: `*${L.nombre}*\n\n${L.intro}\n\nAntes de empezar, revisa si tu empresa cumple los requisitos. El diagnóstico es totalmente gratis.`, buttons: [{ id: `f${k}r`, title: "✅ Requisitos" }, ayuda, volver], img: L.img, video: true };
  if (n === "r") return { text: REQUISITOS_FPS, buttons: [ayuda, ya, volver], img: null };
  if (n === 4) return { text: comenzarYa(k), buttons: [{ id: `f${k}d`, title: "🩺 Pedir diagnóstico" }, dudaBtn("f"), { id: "fabricas", title: "⬅️ Fábricas" }], img: null };
  if (n === "d") return { text: diagnosticoGratis(k), buttons: [dudaBtn("f"), MENU_INICIO], img: null };
  const sig = n < 3 ? [{ id: `f${k}${n + 1}`, title: "➡️ " + TEMAS[n + 1] }] : [];
  return { text: L.temas[n], buttons: [...sig, ya, volver].slice(0, 3), img: null };
}

const RESPUESTAS = {
  fpsreq: {
    text:
      "*¿Tu empresa aplica?*\n\n" +
      "Revisa que cumpla esto:\n" +
      "• Es de manufactura, agroindustria (no agricultura) o servicios\n" +
      "• Tiene 2 años o más de constituida y operando\n" +
      "• Tiene 4 personas o más vinculadas\n" +
      "• La matrícula mercantil está al día\n" +
      "• No ha participado 3 veces en el programa\n\n" +
      "💰 *Aporte de la empresa:* micro $1.410.000, pequeña $2.820.000 y mediana $4.230.000. El resto lo cubre el programa.\n\n" +
      "*Cómo entrar:* la empresa se inscribe en línea y hace un autodiagnóstico (debe sacar 49,5 o más). La Cámara de Comercio le asigna un gestor y la empresa elige su extensionista de la Base Nacional.\n\n" +
      "Inscripción: https://www.innpulsacolombia.com/portfolio/fabricas-de-productividad/\n" +
      "Más detalle: " + SITE + "/fabricas-de-productividad/\n\n" +
      "_Según los Términos V19.1 (nov. 2026); pueden cambiar._",
    buttons: [DX_BTN, dudaBtn("f"), MENU_BTN],
  },
  tools: {
    text:
      "*Herramientas gratuitas*\n" +
      "Funcionan en tu navegador y no piden registro.\n\n" +
      "*Para tus ventas*\n" +
      "• Ventas y cumplimiento: " + T("ventas") + "\n" +
      "• Tasa de conversión: " + T("tasa-conversion-clientes") + "\n" +
      "• Ticket promedio de compra: " + T("ticket-promedio-compra") + "\n" +
      "• Clientes activos: " + T("clientes-activos") + "\n" +
      "• Clientes rentables: " + T("clientes-rentables") + "\n" +
      "• Valor de un cliente en el tiempo: " + T("valor-vitalicio-cliente") + "\n\n" +
      "*Para tu equipo*\n" +
      "• Productividad laboral: " + T("productividad-laboral-pl") + "\n" +
      "• Costo de las tareas que no aportan: " + T("canac-costo-actividades") + "\n" +
      "• Proporción de tareas que no aportan: " + T("panac") + "\n\n" +
      "Todas: " + SITE + "/finanzas/",
    buttons: [DX_BTN, AG_BTN, MENU_BTN],
  },
  resultado: {
    text:
      "Con gusto revisamos tu resultado.\n\n" +
      "Escríbeme en un mensaje el valor que te dio, el periodo que mediste y qué decisión quieres tomar. David lo revisa y te responde.\n\n" +
      "_Una calculadora da una referencia; para decidir hay que validar los datos y el periodo._",
    buttons: [AG_BTN, MENU_BTN],
    notify: "quiere revisar el resultado de una herramienta",
  },
  charlas: {
    text:
      "*Conferencias y talleres*\n\n" +
      "Temas: estrategia comercial, productividad laboral, liderazgo, indicadores de gestión e inteligencia artificial para empresas.\n\n" +
      "Escríbeme en un mensaje la entidad, el tema, la fecha tentativa, la ciudad y cuántas personas asisten, y David te envía la propuesta.",
    buttons: [MENU_BTN],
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
      "• Portafolio: " + SITE + "/catalogo/\n\n" +
      "Todo en un solo lugar: " + SITE + "/enlaces/",
    buttons: [DX_BTN, MENU_BTN],
  },
  david: {
    // Si DAVID_WA está configurado (número personal de David), la conversación humana pasa a ese chat.
    text: process.env.DAVID_WA
      ? "Claro. David te atiende personalmente en su WhatsApp (el mensaje ya va escrito):\n\n" +
        "https://wa.me/" + process.env.DAVID_WA + "?text=" + encodeURIComponent("Hola David, vengo del asistente y tengo una consulta.") +
        "\n\nSi quieres seguir viendo opciones, escribe *menú*."
      : "Listo. Le avisé a David y te responde personalmente por este chat.\n\nCuéntame en un mensaje qué necesitas para que llegue con todo el contexto.",
    buttons: [MENU_BTN],
    notify: "pidió hablar con David",
    pause: true,
  },
};

// ---------- Diagnóstico rápido (sin base de datos: las respuestas viajan en el id del botón) ----------
// Cada pregunta: opciones con [título, puntos de brecha]. 0 = práctica instalada, 2 = brecha.
export const DX = [
  { key: "sector", q: "¿A qué se dedica tu empresa?",
    opts: [["Manufactura", 0], ["Agroindustria", 0], ["Servicios", 0], ["Comercio", 0], ["Otra actividad", 0]] },
  { key: "tamano", q: "¿Cuántas personas trabajan en la empresa (con cualquier tipo de contrato)?",
    opts: [["1 a 3", 0], ["4 a 10", 0], ["11 a 50", 0], ["51 a 200", 0], ["Más de 200", 0]] },
  { key: "v1", area: "ventas", q: "¿Revisas cada mes las ventas por cliente o por producto?",
    opts: [["Sí, con datos", 0], ["A veces", 1], ["No", 2]] },
  { key: "v2", area: "ventas", q: "¿Sabes cuántas cotizaciones o contactos terminan en venta?",
    opts: [["Sí, lo mido", 0], ["Aproximado", 1], ["No", 2]] },
  { key: "p1", area: "productividad", q: "¿Mides cuánto produce o vende cada trabajador?",
    opts: [["Sí, cada mes", 0], ["Parcialmente", 1], ["No", 2]] },
  { key: "p2", area: "productividad", q: "¿Los procesos clave están definidos y el equipo tiene metas medibles?",
    opts: [["Sí", 0], ["En parte", 1], ["No", 2]] },
  { key: "reto", q: "¿Cuál es el reto que más te preocupa hoy?",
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
  ["Sábado Medellín", "Presencial, sábado entre 7 a. m. y 5 p. m. en Medellín"],
  ["Sábado Caucasia", "Presencial, sábado entre 7 a. m. y 5 p. m. en Caucasia"],
  ["Sábado otro municipio", "Presencial, sábado, en otro municipio de Antioquia"],
  ["Videollamada 2 h", "Videollamada de 2 horas, lunes a viernes de 6 a 8 p. m."],
];
const FRANJAS = ["Mañana", "Tarde", "Me da igual"];

function agendaMenu() {
  return {
    type: "list",
    body: { text: "*Agendar sesión*\n\nAtiendo los sábados de 7 a. m. a 5 p. m. de forma presencial, y por videollamada de 2 horas de lunes a viernes, de 6 a 8 p. m., para que tu operación no se detenga.\n\n¿Qué modalidad prefieres?" },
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
const sendMenu = (to) => sendInteractive(to, inicio());

// Catálogo de Meta conectado al número del bot (WHATSAPP_CATALOG=1 cuando ya está conectado en WhatsApp Manager).
// Sin catálogo conectado, envía el portafolio de la web.
export const CATALOG_ID = () => process.env.WHATSAPP_CATALOG_ID || "899984173175409";
export function catalogoMensaje(conectado = !!process.env.WHATSAPP_CATALOG) {
  return {
    type: "button",
    header: { type: "image", image: { link: IMG("bienvenida") } },
    body: { text: "🛍️ *Catálogo David Arteaga®*\n\nTres paquetes, para que encuentres rápido lo que necesitas:\n\n💼 *Consultoría empresarial:* Fábricas de Productividad, Gestión Comercial y Productividad Laboral.\n🏦 *Gerencia bancaria:* créditos del Banco Agrario para tu empresa o para ti.\n🎓 *Docencia:* conferencias y talleres de la Facultad de Ciencias Económicas y Administrativas del ITM.\n\n¿Cuál quieres ver?" + (conectado ? "" : "\n\nTambién en: " + SITE + "/catalogo/") },
    action: { buttons: PAQUETES.map((p) => ({ type: "reply", reply: { id: `cat-${p.id}`, title: p.boton } })) },
  };
}
// Lista de productos de un paquete (mensaje de varios productos de Meta, hasta 30 productos en 10 secciones).
export function paqueteMensaje(id, conectado = !!process.env.WHATSAPP_CATALOG) {
  const p = PAQUETES.find((x) => x.id === id);
  if (!p || !conectado) return null;
  return {
    type: "product_list",
    header: { type: "text", text: p.titulo },
    body: { text: id === "gerencia" ? "Créditos del Banco Agrario de Colombia. Toca uno para ver el detalle y escríbeme si te interesa." : "Toca uno para ver el detalle y escríbeme si te interesa." },
    footer: { text: id === "gerencia" ? "Aplican términos y condiciones" : id === "consultoria" ? "David Arteaga® · Consultor" : "David Arteaga® · Docente ITM" },
    action: { catalog_id: CATALOG_ID(), sections: seccionesPaquete(id).map((s) => ({ title: s.title.slice(0, 24), product_items: s.ids.map((r) => ({ product_retailer_id: r })) })) },
  };
}
// Convierte el id de un producto del catálogo (catalogo/feed.csv) en la acción del bot.
export function desdeCatalogo(rid) {
  if (!rid) return null;
  if (rid === "fps-comercial") return "fci";
  if (rid === "fps-productividad") return "fpi";
  if (/^doc-/.test(rid)) return "charlas";
  let m = /^([cp])0(\d)$/.exec(rid);
  if (m) return `${m[1]}${+m[2] - 1}`;
  m = /^b-(.+)$/.exec(rid);
  if (m) {
    const i = BANCA.findIndex(([, n]) => slugCat(n) === m[1]);
    if (i >= 0) return `b${i}`;
  }
  return null;
}
async function sendCatalogo(to) {
  return sendInteractive(to, catalogoMensaje());
}
const PAQUETE_WEB = { consultoria: "consultoria", gerencia: "gerencia", docencia: "docencia" };
async function sendPaquete(to, id) {
  const m = paqueteMensaje(id);
  if (m) return sendInteractive(to, m);
  const sig = { consultoria: { id: "fabricas", title: "🏭 Fábricas" }, gerencia: { id: "banca", title: "🏦 Banco Agrario" }, docencia: { id: "charlas", title: "🎤 Conferencias" } }[id];
  return sendButtons(to, "Mira el paquete completo aquí:\n" + SITE + "/catalogo/#" + PAQUETE_WEB[id], [sig, MENU_INICIO]);
}

async function sendButtons(to, text, buttons, img, video = false) {
  // Un mensaje con botones acepta hasta 1.024 caracteres: si el texto es más largo, va aparte (sin imagen).
  if (text.length > 1024) {
    await sendText(to, text);
    text = "¿Qué quieres hacer ahora?";
    img = null;
  }
  return sendInteractive(to, {
    type: "button",
    ...(img ? { header: cabecera(img, video) } : {}),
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

// ---------- Origen de cada contacto ----------
// Los enlaces de la web y de las redes agregan al mensaje prellenado una línea como
// «Vengo de Instagram, por la página web.» (ver /origen.js). El bot la lee, la quita antes de
// interpretar el mensaje y guarda el origen del contacto. Sin esa línea, el contacto llegó
// directo por WhatsApp. Los anuncios de Meta (clic a WhatsApp) traen su propio «referral».
const REDES = { instagram: "Instagram", facebook: "Facebook", linkedin: "LinkedIn", tiktok: "TikTok", youtube: "YouTube", google: "Google" };
export const ORIGEN_DIRECTO = "WhatsApp directo";
const ORIGEN = new Map(); // origen conocido en esta ejecución (respaldo cuando no hay Redis)
const RE_TAG = /\s*\(?\s*(?:vengo|llegu[eé]) (?:de|por) (la p[aá]gina web|tu p[aá]gina|tus redes|instagram|facebook|linkedin|tiktok|youtube|google)(?:,? (?:por|desde) (?:la|tu) p[aá]gina web)?\.?\s*\)?\s*$/i;
const sinTildes = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function leerOrigen(msg = {}, text = "") {
  const ref = msg.referral;
  if (ref) {
    const u = sinTildes(ref.source_url || "");
    const red = /instagram/.test(u) ? "Instagram" : /facebook|fb\.me/.test(u) ? "Facebook" : "Meta";
    const tipo = ref.source_type === "ad" ? "anuncio" : "publicación";
    return { origen: `${red} (${tipo})`, limpio: text, detalle: (ref.headline || ref.body || "").slice(0, 120) };
  }
  const m = text.match(RE_TAG);
  if (m) {
    const k = sinTildes(m[1]);
    const red = REDES[k] || (/redes/.test(k) ? "Redes sociales" : null);
    const viaWeb = /p[aá]gina web/i.test(m[0].slice(m[0].indexOf(m[1]) + m[1].length));
    const origen = red ? (viaWeb ? `${red} (por la página web)` : red) : "Página web";
    return { origen, limpio: text.slice(0, m.index).replace(/[\s,.;:]+$/, "") };
  }
  // Mensajes que solo se escriben desde la web, aunque no traigan la línea de origen.
  const f = text.match(/me conoci[oó] por:\s*(.+)$/im);
  if (f) return { origen: "Página web (formulario)", limpio: text, detalle: "Dijo que lo conoció por: " + f[1].trim() };
  if (/^quiero revisar mi resultado de /i.test(text)) return { origen: "Página web (herramientas)", limpio: text };
  if (/^hola david, quiero (informaci[oó]n sobre|inscribir mi empresa|una propuesta de conferencia)/i.test(text)) return { origen: "Página web (portafolio)", limpio: text };
  return { origen: null, limpio: text };
}

// Registra el contacto la primera vez y conserva su origen. Si llegó sin origen y después
// escribe desde un enlace etiquetado, se corrige el origen.
async function registrarContacto(from, nombre, leido) {
  const clave = "wa:contactos";
  const previo = await kv("HGET", clave, from);
  let c = null;
  try { c = previo ? JSON.parse(previo) : null; } catch { c = null; }
  const ahora = new Date().toISOString();
  if (!c) c = { wa_id: from, nombre: nombre || "", origen: leido.origen || ORIGEN.get(from) || ORIGEN_DIRECTO, primera: ahora, mensajes: 0 };
  else if (leido.origen && c.origen === ORIGEN_DIRECTO) c.origen = leido.origen;
  if (leido.detalle && !c.detalle) c.detalle = leido.detalle;
  if (nombre && !c.nombre) c.nombre = nombre;
  c.ultima = ahora;
  c.mensajes = (c.mensajes || 0) + 1;
  ORIGEN.set(from, c.origen);
  await kv("HSET", clave, from, JSON.stringify(c));
  return c;
}

async function saveLead(lead) {
  const row = { fecha: new Date().toISOString(), canal: "whatsapp", origen: ORIGEN.get(lead.wa_id) || ORIGEN_DIRECTO, ...lead };
  await kv("LPUSH", "wa:leads", JSON.stringify(row));
  await kv("LTRIM", "wa:leads", "0", "1999");
  if (lead.motivo) {
    const c = await kv("HGET", "wa:contactos", lead.wa_id);
    if (c) {
      try { await kv("HSET", "wa:contactos", lead.wa_id, JSON.stringify({ ...JSON.parse(c), motivo: lead.motivo })); } catch {}
    }
  }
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
  const origen = ORIGEN.get(from) || ORIGEN_DIRECTO;
  const resumen = `${name || "Sin nombre"} (${/^\d+$/.test(from) ? "+" + from : "usuario de WhatsApp sin número visible"}) · Origen: ${origen} · ${motivo}${texto ? " · " + texto.slice(0, 300) : ""}`.replace(/\s*\n+\s*/g, " · ");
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
  [/cat[aá]logo|portafolio|productos/i, "catalogo"],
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
  const c = COMERCIAL.findIndex((n) => t.startsWith(norm(n)));
  if (c >= 0) return `c${c}`;
  const pr = PRODUCTIVIDAD.findIndex((n) => t.startsWith(norm(n)));
  if (pr >= 0) return `p${pr}`;
  return null;
}

export function route(text) {
  if (!text) return "menu";
  const p = rutaPortafolio(text);
  if (p) return p;
  if (text.length < 80) {
    if (/^(men[uú]|inicio)$/i.test(text)) return "menu";
    const t = norm(text);
    const b = BANCA.findIndex(([, n]) => n.length > 8 && t.includes(norm(n)));
    if (b >= 0) return `b${b}`;
    if (/\bpyme|empresa.*credito|credito.*empresa/.test(t)) return "bg0";
    for (const [re, id] of RUTAS) if (re.test(text)) return id;
  }
  if (SALUDOS.test(text) && text.length < 40) return "saludo";
  if (text.length >= 40) return "solicitud";
  return "menu";
}

// ---------- Lógica del bot ----------
async function doAction(from, contact, id) {
  const fullName = contact?.profile?.name || "";

  if (id === "menu") return sendInteractive(from, inicio());
  if (id === "mas") return sendInteractive(from, MAS);
  if (id === "catalogo") return sendCatalogo(from);
  if (/^cat-(consultoria|gerencia|docencia)$/.test(id)) return sendPaquete(from, id.slice(4));
  if (id === "fabricas") return sendInteractive(from, fabricasInicio());
  if (/^f[cp]([0-4]|i|r|d)$/.test(id)) {
    const t = fabricasTema(id[1], /\d/.test(id[2]) ? +id[2] : id[2]);
    await sendButtons(from, t.text, t.buttons, t.img, t.video);
    if (id[2] === "4") await notifyOwner(from, fullName, `Fábricas: vio el registro (${LINEAS[id[1]].nombre})`);
    if (id[2] === "d") await notifyOwner(from, fullName, `Fábricas: SOLICITA DIAGNÓSTICO GRATIS (${LINEAS[id[1]].nombre})`);
    return;
  }
  if (/^d\d{1,2}$/.test(id) && BANCA[+id.slice(1)]) {
    const i = +id.slice(1);
    const g = grupoDe(i);
    await sendButtons(from, bancaDocumentos(i), [dudaBtn(`b${i}`), { id: `bg${g < 0 ? 0 : g}`, title: "⬅️ Otros créditos" }, MENU_INICIO]);
    return notifyOwner(from, fullName, `pidió documentos de ${BANCA[i][1]}`);
  }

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
    const g = grupoDe(i);
    await sendButtons(from, bancaProducto(i),
      [{ id: `d${i}`, title: "📄 Enviar documentos" }, dudaBtn(`b${i}`), { id: `bg${g < 0 ? 0 : g}`, title: "⬅️ Otros créditos" }], "banca");
    return notifyOwner(from, fullName, `consulta de banca: ${BANCA[i][1]}`);
  }

  if (id === "comercial") return sendInteractive(from, serviciosLista("c"));
  if (id === "productividad") return sendInteractive(from, serviciosLista("p"));
  if (/^[cp]\d$/.test(id) && (id[0] === "c" ? SERVICIOS_COMERCIAL : SERVICIOS_PRODUCTIVIDAD)[+id[1]]) {
    await sendButtons(from, servicioDetalle(id[0], +id[1]), [AG_BTN, dudaBtn(id), MENU_BTN], id[0] === "c" ? "comercial" : "productividad");
    return notifyOwner(from, fullName, `consulta de servicio: ${temaDuda("q" + id)}`);
  }

  if (/^q/.test(id) && temaDuda(id)) {
    const tema = temaDuda(id);
    await sendButtons(from, dudaTexto(tema, from), [MENU_BTN]);
    await pause(from);
    return notifyOwner(from, fullName, `tiene una duda sobre ${tema}`);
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

  if (id === "david" && process.env.DAVID_WA) {
    await sendButtons(from,
      "Claro. David te atiende personalmente en su WhatsApp (el mensaje ya va escrito):\n\n" +
      davidLink("Hola David, vengo del asistente y tengo una consulta.", from) +
      "\n\nSi quieres seguir viendo opciones, escribe *menú*.", [MENU_BTN]);
    await pause(from);
    return notifyOwner(from, fullName, "pidió hablar con David");
  }
  const r = RESPUESTAS[id];
  if (!r) return sendMenu(from);
  await sendButtons(from, r.text, r.buttons, r.img);
  if (r.pause) await pause(from);
  if (r.notify) await notifyOwner(from, fullName, r.notify);
}

export async function handleMessage(msg, contact) {
  const from = msg.from || msg.from_user_id || contact?.wa_id || contact?.user_id;
  if (!from) return console.error("bot: mensaje sin remitente", Object.keys(msg));
  const name = contact?.profile?.name?.split(" ")[0] || "";

  if (!(await firstTime(msg.id))) return;
  wa({ status: "read", message_id: msg.id }).catch(() => {});

  const leido = leerOrigen(msg, (msg.text?.body || "").trim());
  if (leido.origen) ORIGEN.set(from, leido.origen);
  await registrarContacto(from, contact?.profile?.name || "", leido);

  if (msg.type === "interactive") {
    const id = msg.interactive?.list_reply?.id || msg.interactive?.button_reply?.id || "menu";
    if (id === "menu") await unpause(from);
    return doAction(from, contact, id);
  }

  // Sin la línea de origen, «Hola. Vengo de Instagram» se interpreta como un saludo.
  const text = leido.limpio || (leido.origen ? "Hola" : "");
  const ruta = route(text);

  // Si David está conversando personalmente con este contacto, el bot calla salvo que pidan el menú.
  if (await isPaused(from)) {
    if (ruta !== "menu") return;
    await unpause(from);
  }

  if (ruta === "saludo") {
    return sendInteractive(from, inicio(name, true));
  }
  if (ruta === "solicitud") {
    // Flujo pedido por David: primero el bot, después él en su WhatsApp (DAVID_WA) con el contexto prellenado.
    const link = davidLink("Hola David, vengo del asistente. " + text.slice(0, 300), from);
    await sendButtons(from,
      link
        ? "Gracias, recibí tus datos y ya le avisé a David. Para seguir con él, escríbele aquí (el mensaje ya va escrito):\n\n" + link
        : "Gracias. Recibí tu mensaje y David te responderá personalmente en este chat lo antes posible.",
      [AG_BTN, MENU_BTN]);
    await pause(from);
    return notifyOwner(from, contact?.profile?.name, "dejó una solicitud", text);
  }
  // Productos del catálogo: carrito («order») o pregunta sobre un producto («referred_product»).
  const refId = msg.type === "order" ? msg.order?.product_items?.[0]?.product_retailer_id : msg.context?.referred_product?.product_retailer_id;
  const accion = desdeCatalogo(refId);
  if (accion) {
    await notifyOwner(from, contact?.profile?.name, `preguntó por ${refId} desde el catálogo`);
    return doAction(from, contact, accion);
  }
  if (msg.type !== "text") {
    // Audios, imágenes o documentos: se avisa a David, el bot no los interpreta.
    const link = davidLink("Hola David, te envío un archivo que mandé al asistente.", from);
    await sendButtons(from,
      link
        ? "Recibido. Los documentos, fotos y audios los revisa David personalmente. Envíaselos a su WhatsApp aquí:\n\n" + link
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
