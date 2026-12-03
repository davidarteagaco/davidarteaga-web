// Genera catalogo/feed.csv (fuente de datos del catálogo de Meta para el bot del 304)
// a partir de los mismos datos del bot. Uso: node scripts/catalogo-feed.mjs
import { writeFileSync } from "node:fs";
import { SERVICIOS_COMERCIAL, SERVICIOS_PRODUCTIVIDAD, BANCA } from "../api/whatsapp.mjs";

const SITE = "https://www.davidarteaga.co";
const NOTA_BANCO = "Aplican términos y condiciones del Banco Agrario de Colombia. Sujeto a estudio y aprobación del banco.";
const NOTA_FPS = "Programa del MinCIT e iNNpulsa Colombia, operado en Antioquia por la Cámara de Comercio de Medellín para Antioquia.";
const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const cap = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

const rows = [];
const items = [];
const add = (id, title, description, price, link, linea) =>
  items.push({ id, linea, nombre: title.split(/ [|·] /)[0] }) &&
  rows.push({ id, title: cap(title, 150), description: cap(description, 5000), availability: "in stock", condition: "new",
    price, link, image_link: `${SITE}/media/catalogo/wa/${id}.jpg`, brand: "David Arteaga®" });

add("fps-comercial", "Fábricas de Productividad · Ventas basadas en datos",
  "Hasta 60 horas de acompañamiento en Gestión Comercial, con meta de mejorar al menos un 8 %. Diagnóstico gratis. Aporte de la empresa: micro $1.410.000, pequeña $2.820.000, mediana $4.230.000. " + NOTA_FPS,
  "1410000 COP", `${SITE}/fabricas-de-productividad/`, "fabricas");
add("fps-productividad", "Fábricas de Productividad · Productividad que genera resultados",
  "Hasta 60 horas de acompañamiento en Productividad Laboral, con meta de mejorar al menos un 8 %. Diagnóstico gratis. Aporte de la empresa: micro $1.410.000, pequeña $2.820.000, mediana $4.230.000. " + NOTA_FPS,
  "1410000 COP", `${SITE}/fabricas-de-productividad/`, "fabricas");

SERVICIOS_COMERCIAL.forEach(([nombre, , necesidad, que, queda], i) =>
  add(`c0${i + 1}`, `${nombre} | Gestión Comercial`, `${necesidad} ${que} Te queda: ${queda}. Puede hacer parte de Fábricas de Productividad o de una asesoría particular.`,
    "0 COP", `${SITE}/catalogo/#comercial`, "comercial"));
SERVICIOS_PRODUCTIVIDAD.forEach(([nombre, , necesidad, que, queda], i) =>
  add(`p0${i + 1}`, `${nombre} | Productividad Laboral`, `${necesidad} ${que} Te queda: ${queda}. Puede hacer parte de Fábricas de Productividad o de una asesoría particular.`,
    "0 COP", `${SITE}/catalogo/#productividad`, "productividad"));
BANCA.forEach(([grupo, nombre, necesidad, c]) => {
  const cond = [c.que, c.monto && `Monto: ${c.monto}.`, c.plazo && `Plazo: ${c.plazo}.`, c.tasa && `Tasa: ${c.tasa}.`, c.garantia && `Garantía: ${c.garantia}.`]
    .filter(Boolean).join(" ");
  add(`b-${slug(nombre)}`, `${nombre} · Banco Agrario`, `${necesidad} ${cond} Escríbeme y te digo qué documentos enviar. ${NOTA_BANCO}`.replace(/\s+/g, " "),
    "0 COP", `${SITE}/catalogo/#banca`, "banca");
});

// Lista para scripts/catalogo-imagenes.py (una imagen cuadrada por producto)
writeFileSync(new URL("../media/catalogo/wa/items.json", import.meta.url), JSON.stringify(items, null, 1) + "\n");

const cols = Object.keys(rows[0]);
const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
writeFileSync(new URL("../catalogo/feed.csv", import.meta.url), [cols.join(","), ...rows.map((r) => cols.map((k) => esc(r[k])).join(","))].join("\n") + "\n");
console.log(`${rows.length} productos en catalogo/feed.csv`);
