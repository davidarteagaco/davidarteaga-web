// Pruebas del bot de WhatsApp sin conexión a Meta: `node --test tests/`
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

process.env.WHATSAPP_PHONE_ID = "123";
process.env.WHATSAPP_TOKEN = "t";
process.env.WHATSAPP_VERIFY_TOKEN = "verifica";
process.env.OWNER_WHATSAPP = "573000000000";
process.env.LEADS_WEBHOOK_URL = "https://leads.example/hook";
process.env.DAVID_WA = "573225347242";

let sent = [];
let leads = [];
globalThis.fetch = async (url, opts = {}) => {
  const body = opts.body ? JSON.parse(opts.body) : null;
  if (url === process.env.LEADS_WEBHOOK_URL) leads.push(body);
  else if (body && body.status !== "read") sent.push(body);
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
};

const bot = await import("../api/whatsapp.mjs");
const reset = () => { sent = []; leads = []; };
let n = 0;
const text = (body) => ({ id: "m" + n++, from: "573111111111", type: "text", text: { body } });
const tap = (id) => ({ id: "m" + n++, from: "573111111111", type: "interactive", interactive: { button_reply: { id } } });
const contact = { profile: { name: "Ana Pérez" }, wa_id: "573111111111" };

// Límites de la API de WhatsApp para mensajes interactivos.
function checkLimits(m) {
  if (m.type === "text") return assert.ok(m.text.body.length <= 4096);
  if (m.type !== "interactive") return;
  const i = m.interactive;
  assert.ok(i.body.text.length <= (i.type === "button" ? 1024 : 4096), "cuerpo demasiado largo");
  if (i.type === "button") {
    assert.ok(i.action.buttons.length <= 3);
    const ids = new Set();
    for (const b of i.action.buttons) {
      assert.ok(b.reply.title.length <= 20, "botón: " + b.reply.title);
      assert.ok(b.reply.id.length <= 256);
      assert.ok(!ids.has(b.reply.id), "id repetido");
      ids.add(b.reply.id);
    }
  } else {
    assert.ok(i.action.button.length <= 20);
    for (const s of i.action.sections) assert.ok(!s.title || s.title.length <= 24, "sección: " + s.title);
    const rows = i.action.sections.flatMap((s) => s.rows);
    assert.ok(rows.length <= 10, "más de 10 filas");
    for (const r of rows) {
      assert.ok(r.title.length <= 24, "fila: " + r.title);
      assert.ok(!r.description || r.description.length <= 72, "descripción: " + r.description);
    }
  }
}

test("saludo muestra bienvenida y menú", async () => {
  reset();
  await bot.handleMessage(text("Hola buenas"), contact);
  assert.equal(sent.length, 1, "tarjeta de marca con saludo y tres bloques");
  const i = sent[0].interactive;
  assert.equal(i.type, "button");
  assert.match(i.header.image.link, /\/media\/bot\/bienvenida\.jpg$/);
  assert.match(i.body.text, /Hola, Ana/);
  assert.deepEqual(i.action.buttons.map((b) => b.reply.id), ["banca", "fabricas", "mas"]);
  sent.forEach(checkLimits);
});

test("enrutamiento de textos prellenados", () => {
  assert.equal(bot.route("Quiero el diagnóstico rápido"), "dx");
  assert.equal(bot.route("Quiero agendar una sesión"), "ag");
  assert.equal(bot.route("Quiero revisar mi resultado de Ticket Promedio de Compra"), "resultado");
  assert.equal(bot.route("Vengo de Instagram"), "redes");
  assert.equal(bot.route("menú"), "menu");
  assert.equal(bot.route("Hola"), "saludo");
  const formulario = "Hola David, quiero solicitar la asesoría gratuita.\n\nNombre: Ana\nEmpresa: X\nMunicipio: Caucasia\nTamaño: Pequeña";
  assert.equal(bot.route(formulario), "solicitud");
});

test("diagnóstico completo: 7 preguntas, resultado y aviso a David", async () => {
  reset();
  await bot.handleMessage(text("diagnóstico"), contact);
  let answers = "";
  const choice = [2, 1, 2, 2, 1, 0, 0]; // servicios, 4-10, brechas en ventas
  for (let k = 0; k < bot.DX.length; k++) {
    const last = sent.at(-1);
    checkLimits(last);
    answers += choice[k];
    await bot.handleMessage(tap("dx" + answers), contact);
  }
  sent.forEach(checkLimits);
  const all = sent.map((m) => m.text?.body || m.interactive?.body?.text).join("\n");
  assert.match(all, /Resultado de tu diagnóstico rápido/);
  assert.match(all, /Ventas: brecha alta/);
  assert.match(all, /podría\* aplicar a Fábricas/);
  assert.equal(leads.length, 1);
  assert.match(leads[0].motivo, /Diagnóstico: Servicios, 4 a 10/);
  assert.ok(sent.some((m) => m.to === "573000000000"), "aviso al dueño");
});

test("todos los resultados del diagnóstico respetan los límites", () => {
  const sizes = bot.DX.map((d) => d.opts.length);
  const combos = (k) => (k === sizes.length ? [""] : combos(k + 1).flatMap((r) => [...Array(sizes[k]).keys()].map((i) => i + r)));
  for (const a of combos(0)) {
    const { text } = bot.dxResult(a);
    assert.ok(text.length <= 4096);
  }
});

test("empresa de 1 a 3 personas no se presenta como elegible", () => {
  assert.match(bot.dxResult("0000000").text, /mínimo 4 personas/);
  assert.match(bot.dxResult("3100000").text, /revisamos con la Cámara/);
});

test("agenda: modalidad, franja y registro", async () => {
  reset();
  await bot.handleMessage(tap("ag"), contact);
  await bot.handleMessage(tap("ag3"), contact);
  await bot.handleMessage(tap("ag3f0"), contact);
  sent.forEach(checkLimits);
  assert.match(sent.at(-2).interactive.body.text, /Solicitud registrada/);
  assert.match(leads[0].motivo, /Videollamada de 2 horas.*Mañana/);
});

test("ids manipulados vuelven al menú", async () => {
  reset();
  await bot.handleMessage(tap("dx9"), contact);
  await bot.handleMessage(tap("ag9"), contact);
  assert.ok(sent.every((m) => m.interactive?.action?.buttons?.[0]?.reply?.id === "banca"), "vuelve al inicio");
});

test("todas las respuestas del menú respetan los límites", async () => {
  for (const id of ["banca", "fabricas", "comercial", "productividad", "tools", "resultado", "charlas", "redes", "david", "menu"]) {
    reset();
    await bot.handleMessage(tap(id), contact);
    assert.ok(sent.length > 0, id);
    sent.forEach(checkLimits);
  }
});

test("webhook: verificación y firma", async () => {
  const ok = await bot.GET(new Request("https://x/api/whatsapp?hub.mode=subscribe&hub.verify_token=verifica&hub.challenge=42"));
  assert.equal(await ok.text(), "42");
  const bad = await bot.GET(new Request("https://x/api/whatsapp?hub.mode=subscribe&hub.verify_token=otro&hub.challenge=42"));
  assert.equal(bad.status, 403);

  process.env.WHATSAPP_APP_SECRET = "s";
  const raw = JSON.stringify({ entry: [] });
  const sig = "sha256=" + crypto.createHmac("sha256", "s").update(raw).digest("hex");
  assert.ok(bot.validSignature(raw, sig));
  assert.ok(!bot.validSignature(raw, "sha256=00"));
  const res = await bot.POST(new Request("https://x/api/whatsapp", { method: "POST", body: raw, headers: { "x-hub-signature-256": "sha256=bad" } }));
  assert.equal(res.status, 401);
  delete process.env.WHATSAPP_APP_SECRET;
});

test("hablar con David entrega el enlace a su WhatsApp personal", async () => {
  reset();
  await bot.handleMessage(tap("david"), contact);
  const body = sent.map((m) => m.text?.body || m.interactive?.body?.text).join("\n");
  assert.match(body, /wa\.me\/573225347242/);
  assert.ok(sent.some((m) => m.to === "573000000000"), "aviso al dueño");
});

test("portafolio: 7 servicios comerciales, 6 de productividad y 17 de banca", () => {
  assert.equal(bot.COMERCIAL.length, 7);
  assert.equal(bot.PRODUCTIVIDAD.length, 6);
  assert.equal(bot.BANCA.length, 17);
  for (const [, n, d] of bot.BANCA) { assert.ok(n.length <= 24, n); assert.ok(d.length <= 72, d); }
});

test("banca: grupos, listas, fichas y aviso a David", async () => {
  reset();
  await bot.handleMessage(tap("banca"), contact);
  assert.equal(sent[0].interactive.type, "button");
  sent.forEach(checkLimits);
  let filas = 0;
  for (let g = 0; g < bot.BANCA_GRUPOS.length; g++) {
    reset();
    await bot.handleMessage(tap("bg" + g), contact);
    assert.equal(sent[0].interactive.type, "list");
    sent.forEach(checkLimits);
    const rows = sent[0].interactive.action.sections.flatMap((s) => s.rows);
    assert.ok(rows.length <= 10);
    filas += rows.length;
  }
  assert.equal(filas, bot.BANCA.length);
  for (let i = 0; i < bot.BANCA.length; i++) {
    reset();
    await bot.handleMessage(tap("b" + i), contact);
    await bot.handleMessage(tap("d" + i), contact);
    sent.forEach(checkLimits);
    const body = sent.map((m) => m.text?.body || m.interactive?.body?.text).join("\n");
    assert.match(body, /sujeto a estudio y aprobación/);
    assert.match(body, /Aplican términos y condiciones del Banco Agrario de Colombia/);
    assert.match(body, /lunes a viernes, de 7:00 a. m. a 12:00 m. y de 2:00 p. m. a 5:00 p. m./);
    assert.ok(body.includes(bot.CORREO_BANCO), "correo para documentos");
    assert.ok(body.includes(bot.SOLICITUD_CREDITO), "enlace de solicitud");
    const [grupo, nombre] = bot.BANCA[i];
    if (grupo === "Empresas" && nombre !== "Crédito para vehículos") assert.match(body, /IBR \+ 4,9 % E\.A\./);
    else assert.doesNotMatch(body, /IBR/);
    assert.ok(sent.some((m) => m.to === "573000000000"), "aviso al dueño");
  }
});

test("fábricas: dos líneas; entrada, requisitos y diagnóstico gratis, cinco temas y comenzar ya", async () => {
  reset();
  await bot.handleMessage(tap("fabricas"), contact);
  assert.deepEqual(sent[0].interactive.action.buttons.map((b) => b.reply.id), ["fci", "fpi", "menu"]);
  for (const k of ["c", "p"]) {
    reset();
    await bot.handleMessage(tap(`f${k}i`), contact);
    assert.deepEqual(sent[0].interactive.action.buttons.map((b) => b.reply.id), [`f${k}r`, `f${k}0`, "fabricas"]);
    reset();
    await bot.handleMessage(tap(`f${k}r`), contact);
    assert.match(sent[0].interactive.body.text, /Diagnóstico gratis/);
    for (let n = 0; n <= 4; n++) {
      reset();
      await bot.handleMessage(tap(`f${k}${n}`), contact);
      const m = sent.find((x) => x.interactive?.type === "button");
      assert.equal(sent.filter((x) => x.to !== "573000000000").length, 1, `f${k}${n}: un solo mensaje`);
      checkLimits(m);
      const t = m.interactive.body.text;
      assert.doesNotMatch(t, /Banco Agrario|IBR/, "Fábricas no mezcla la banca");
      if (n < 3) assert.equal(m.interactive.action.buttons[0].reply.id, `f${k}${n + 1}`);
      if (n === 1) assert.match(t, /al menos un 8 %/);
      if (n === 4) {
        assert.match(t, /innpulsacolombia\.com/);
        assert.ok(t.endsWith(bot.NOTA_FPS));
      }
    }
  }
  assert.match(bot.NOTA_FPS, /iNNpulsa Colombia, operado en Antioquia por la Cámara de Comercio de Medellín para Antioquia/);
});

test("banca no mezcla Fábricas", async () => {
  for (const id of ["banca", "bg0", "bg1", "b10", "d10", "b3", "d3"]) {
    reset();
    await bot.handleMessage(tap(id), contact);
    const body = sent.map((m) => [m.text?.body, m.interactive?.body?.text, ...(m.interactive?.action?.sections || []).flatMap((s) => s.rows.map((r) => r.title + r.description))].join(" ")).join(" ");
    assert.doesNotMatch(body, /Fábricas|iNNpulsa|extensionista/, id);
  }
});

test("enlaces del portafolio llegan al servicio o producto correcto", () => {
  const r = (t) => bot.route("Hola David, quiero información sobre " + t);
  assert.equal(r("Cupo de tesorería del Banco Agrario"), "b0");
  assert.equal(r("Libranza compra de obligaciones del Banco Agrario"), "b8");
  assert.equal(r("Libranza libre inversión del Banco Agrario"), "b9");
  assert.equal(r("Crédito de libre destinación del Banco Agrario"), "b7");
  assert.equal(r("Vivienda No VIS del Banco Agrario"), "b4");
  assert.equal(r("Vivienda VIS del Banco Agrario"), "b3");
  assert.equal(r("Embudo de ventas y ciclo comercial"), "c3");
  assert.equal(r("Análisis de cargas laborales"), "p1");
  assert.equal(bot.route("Necesito capital de trabajo"), "b10");
  assert.equal(bot.route("Crédito para mi pyme"), "bg0");
  assert.equal(bot.route("Necesito un crédito"), "banca");
});

test("audios y fotos: se remiten al WhatsApp personal de David", async () => {
  reset();
  await bot.handleMessage({ id: "m" + n++, from: "573111111111", type: "audio", audio: { id: "x" } }, contact);
  const body = sent.map((m) => m.text?.body || m.interactive?.body?.text).join("\n");
  assert.match(body, /wa\.me\/573225347242/);
});

test("cliente sin número visible (solo BSUID): el bot responde con recipient", async () => {
  reset();
  const bsuid = "CO.13491208655302741918";
  const c = { profile: { name: "Luis", username: "luis.co" }, user_id: bsuid };
  await bot.handleMessage({ id: "m" + n++, from_user_id: bsuid, type: "text", text: { body: "Hola" } }, c);
  assert.ok(sent.length >= 1, "debe enviar el saludo con opciones");
  for (const m of sent) {
    assert.equal(m.to, undefined);
    assert.equal(m.recipient, bsuid);
    assert.equal(m.recipient_type, "individual");
  }
  assert.deepEqual(bot.destino({ to: "573111111111", type: "text" }), { to: "573111111111", type: "text" });
});

test("solicitud con datos: el bot avisa y entrega el enlace al WhatsApp de David", async () => {
  reset();
  await bot.handleMessage(text("Soy Ana Pérez de Medellín, persona natural comerciante, necesito 20 millones para capital de trabajo"), { ...contact, wa_id: "573111111199" });
  const body = sent.map((m) => m.text?.body || m.interactive?.body?.text).join("\n");
  assert.match(body, /wa\.me\/573225347242\?text=/);
  assert.ok(sent.some((m) => m.to === "573000000000"), "aviso al dueño");
  sent.forEach(checkLimits);
});

test("sin listas numeradas ni contadores en ningún mensaje", async () => {
  const ids = ["menu", "mas", "banca", "bg0", "bg1", "fabricas", "fci", "fcr", "fc0", "fc2", "fp3", "fp4", "d10", "fpsreq", "comercial", "productividad", "c0", "p5", "b10", "b3", "qb10", "qc0", "qf", "tools", "charlas", "redes", "david", "dx"];
  for (const id of ids) {
    reset();
    await bot.handleMessage(tap(id), contact);
    sent.forEach(checkLimits);
    const body = sent.map((m) => [m.text?.body, m.interactive?.body?.text, ...(m.interactive?.action?.sections || []).map((s) => s.title)].join("\n")).join("\n");
    assert.doesNotMatch(body, /(^|\n)\s*\*?\d+[.)]\*?\s/, id + ": lista numerada");
    assert.doesNotMatch(body, /\b\d\/\d\b/, id + ": contador");
  }
});

test("embudo Pyme: banca → Pymes → crédito con condiciones → documentos con oficina y correo", async () => {
  reset();
  await bot.handleMessage(tap("banca"), contact);
  assert.deepEqual(sent[0].interactive.action.buttons.map((b) => b.reply.id), ["bg0", "bg1", "menu"]);
  reset();
  await bot.handleMessage(tap("bg0"), contact);
  const rows = sent[0].interactive.action.sections[0].rows;
  assert.equal(rows[0].title, "Capital de trabajo");
  reset();
  await bot.handleMessage(tap(rows[0].id), contact);
  const ficha = sent.find((m) => m.interactive).interactive;
  for (const k of ["Monto", "Plazo", "Tasa", "Garantía"]) assert.match(ficha.body.text, new RegExp("• " + k + ": "));
  assert.deepEqual(ficha.action.buttons.map((b) => b.reply.title), ["📄 Enviar documentos", "💬 Tengo una duda", "⬅️ Otros créditos"]);
  reset();
  await bot.handleMessage(tap(ficha.action.buttons[0].reply.id), contact);
  const docs = sent.find((m) => m.interactive).interactive.body.text;
  for (const d of bot.DOCS_EMPRESA) assert.ok(docs.includes(d), d);
  assert.ok(docs.includes(bot.CORREO_BANCO));
  assert.match(docs, /oficina del Banco Agrario/);
  assert.ok(docs.includes(bot.OFICINA_BANCO));
  assert.equal(sent.filter((m) => m.to !== "573000000000").length, 1, "documentos en un solo mensaje");
});

test("documentos de personas: asalariado e independiente", async () => {
  reset();
  await bot.handleMessage(tap("d3"), contact);
  const docs = sent.find((m) => m.interactive).interactive.body.text;
  for (const d of [...bot.DOCS_ASALARIADO, ...bot.DOCS_INDEPENDIENTE]) assert.ok(docs.includes(d), d);
  assert.doesNotMatch(docs, /Composición accionaria/);
});

test("servicios: lista por necesidad y ficha con cita o duda", async () => {
  reset();
  await bot.handleMessage(tap("comercial"), contact);
  assert.equal(sent[0].interactive.action.sections[0].rows.length, 7);
  reset();
  await bot.handleMessage(tap("c3"), contact);
  const body = sent[0].interactive.body.text;
  assert.match(body, /Embudo de ventas/);
  reset();
  await bot.handleMessage(tap("qc3"), contact);
  assert.match(sent[0].interactive.body.text, /wa\.me\/573225347242/);
  assert.ok(sent.some((m) => m.to === "573000000000"), "aviso al dueño");
});

test("catálogo: tres paquetes y lista de productos por paquete", async () => {
  const m = await import("../api/whatsapp.mjs");
  const menu = m.catalogoMensaje(true);
  assert.equal(menu.type, "button");
  assert.ok(menu.body.text.length <= 1024);
  assert.deepEqual(menu.action.buttons.map((b) => b.reply.id), ["cat-consultoria", "cat-gerencia", "cat-docencia"]);
  for (const b of menu.action.buttons) assert.ok(b.reply.title.length <= 20, b.reply.title);
  for (const p of m.PAQUETES) {
    const l = m.paqueteMensaje(p.id, true);
    assert.equal(l.type, "product_list");
    const n = l.action.sections.reduce((t, s) => t + s.product_items.length, 0);
    assert.ok(n > 0 && n <= 30 && l.action.sections.length <= 10, p.id);
    for (const s of l.action.sections) assert.ok(s.title.length <= 24, s.title);
  }
  assert.equal(m.paqueteMensaje("consultoria", false), null);
});

test("catálogo: cada producto del feed lleva a su ficha en el bot", async () => {
  const m = await import("../api/whatsapp.mjs");
  const fs = await import("node:fs");
  const ids = fs.readFileSync(new URL("../catalogo/feed.csv", import.meta.url), "utf8").trim().split("\n").slice(1).map((l) => l.split(",")[0].replace(/"/g, ""));
  assert.equal(ids.length, 39);
  for (const id of ids) assert.ok(m.desdeCatalogo(id), id);
  const enPaquetes = m.PAQUETES.flatMap((p) => m.seccionesPaquete(p.id).flatMap((s) => s.ids));
  assert.deepEqual([...enPaquetes].sort(), [...ids].sort(), "cada producto está en un paquete");
  assert.equal(m.desdeCatalogo("c01"), "c0");
  assert.equal(m.desdeCatalogo("p06"), "p5");
});

test("origen: lee la línea que agregan la web y las redes, y la quita antes de responder", () => {
  const o = (t, msg = {}) => bot.leerOrigen(msg, t);
  assert.deepEqual(o("Hola\n\nVengo de Instagram, por la página web."), { origen: "Instagram (por la página web)", limpio: "Hola" });
  assert.deepEqual(o("Hola. Vengo de LinkedIn."), { origen: "LinkedIn", limpio: "Hola" });
  assert.equal(o("Quiero agendar una sesión\n\nVengo de la página web.").limpio, "Quiero agendar una sesión");
  assert.equal(o("Quiero agendar una sesión\n\nVengo de la página web.").origen, "Página web");
  assert.equal(o("Hola, vengo de tus redes").origen, "Redes sociales");
  assert.equal(o("Quiero revisar mi resultado de Ticket Promedio").origen, "Página web (herramientas)");
  assert.equal(o("Hola David, quiero información sobre Polivalencia").origen, "Página web (portafolio)");
  assert.equal(o("Nombre: Ana\nMe conoció por: Cámara de Comercio").origen, "Página web (formulario)");
  assert.equal(o("Hola", { referral: { source_url: "https://www.instagram.com/p/x", source_type: "ad" } }).origen, "Instagram (anuncio)");
  assert.equal(o("hola buenas").origen, null);
  assert.equal(bot.route(o("Hola\n\nVengo de Instagram, por la página web.").limpio), "saludo");
});

test("origen: el aviso a David y el registro dicen de dónde llegó el contacto", async () => {
  reset();
  const otro = { profile: { name: "Luis" }, wa_id: "573122222222" };
  const m = (body) => ({ id: "m" + n++, from: "573122222222", type: "text", text: { body } });
  await bot.handleMessage(m("Quiero agendar una sesión\n\nVengo de Facebook, por la página web."), otro);
  assert.equal(sent.at(-1).type, "interactive", "abre la agenda, no trata el mensaje como solicitud");
  await bot.handleMessage({ id: "m" + n++, from: "573122222222", type: "interactive", interactive: { button_reply: { id: "ag1f0" } } }, otro);
  assert.equal(leads.at(-1).origen, "Facebook (por la página web)");
  const aviso = sent.find((x) => x.to === process.env.OWNER_WHATSAPP);
  assert.match(aviso.text.body, /Origen: Facebook \(por la página web\)/);

  reset();
  await bot.handleMessage({ id: "m" + n++, from: "573133333333", type: "text", text: { body: "Buenas tardes, quisiera que me ayudaran con un tema de mi empresa familiar" } }, { profile: { name: "Sara" }, wa_id: "573133333333" });
  assert.equal(leads.at(-1).origen, bot.ORIGEN_DIRECTO);
  assert.match(sent.find((x) => x.to === process.env.OWNER_WHATSAPP).text.body, /Origen: WhatsApp directo/);
  assert.match(JSON.stringify(sent.find((x) => x.to === "573133333333")), /Llegu%C3%A9%20por%3A%20WhatsApp%20directo/, "el paso al 322 lleva el origen");
});
