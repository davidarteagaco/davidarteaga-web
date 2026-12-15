import test from "node:test";
import assert from "node:assert/strict";
import { destinoWhatsApp, GET as ir } from "../api/ir.mjs";
import { registrar } from "../api/evento.mjs";
import { GET as metricas } from "../api/metricas.mjs";

test("la salida a WhatsApp lleva mensaje y referencia de origen", () => {
  const d = destinoWhatsApp("diagnostico", "inicio");
  assert.equal(d.motivo, "diagnostico");
  assert.match(d.url, /^https:\/\/wa\.me\/573225347242\?text=/);
  assert.match(decodeURIComponent(d.url), /\(Ref\. web-inicio\)$/);
});

test("motivo u origen desconocidos se normalizan", () => {
  const d = destinoWhatsApp("<script>", "Hola Mundo!!");
  assert.equal(d.motivo, "whatsapp");
  assert.equal(d.origen, "holamundo");
});

test("/api/ir redirige con 302", async () => {
  const r = await ir(new Request("https://x.co/api/ir?m=califica&o=verificador"));
  assert.equal(r.status, 302);
  assert.match(r.headers.get("location"), /wa\.me\/573225347242/);
});

test("solo se registran eventos permitidos", async () => {
  assert.equal(await registrar("visita"), true);
  assert.equal(await registrar("calculadora-pl", "herramientas"), true);
  assert.equal(await registrar("correo@persona.com"), false);
  assert.equal(await registrar(""), false);
});

test("las métricas exigen clave", async () => {
  delete process.env.METRICAS_CLAVE;
  const r = await metricas(new Request("https://x.co/api/metricas"));
  assert.equal(r.status, 403);
});
