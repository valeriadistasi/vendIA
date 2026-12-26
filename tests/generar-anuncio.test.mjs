// Prueba la función con una API de Anthropic simulada (no gasta saldo).
// Correr con: node --test
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import generar from "../netlify/functions/generar-anuncio.mjs";

const SITIO = "https://vendia.example";
const ANUNCIO = { texto: "Hola", cta: "Escribime", hashtags: ["#moda", "ropa linda", "faja"], tip: "A la tarde" };
const PEDIDO = { foto: "/9j/AAAA", tipo: "ropa", red: "instagram", tono: "emotivo", precio: "29.99", whatsapp: "5491122334455", extra: "" };

const fetchReal = globalThis.fetch;
const errorReal = console.error;
let enviados;

function simular(estado, cuerpo) {
  globalThis.fetch = async (url, opciones) => {
    enviados.push({ url, headers: opciones.headers, cuerpo: JSON.parse(opciones.body) });
    return Response.json(cuerpo, { status: estado });
  };
}
const respuestaIA = (texto, stop_reason = "end_turn") => ({
  stop_reason,
  content: [{ type: "thinking", thinking: "" }, { type: "text", text: texto }],
});
async function pedir(cuerpo, headers = { "sec-fetch-site": "same-origin" }) {
  const res = await generar(
    new Request(SITIO + "/api/generar-anuncio", {
      method: "POST",
      headers,
      body: typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo),
    }),
  );
  return { estado: res.status, headers: res.headers, datos: await res.json() };
}

beforeEach(() => {
  enviados = [];
  process.env.ANTHROPIC_API_KEY = "clave-de-prueba";
  console.error = () => {};
  simular(200, respuestaIA(JSON.stringify(ANUNCIO)));
});
afterEach(() => {
  globalThis.fetch = fetchReal;
  console.error = errorReal;
});

test("devuelve el anuncio y normaliza los hashtags", async () => {
  const r = await pedir(PEDIDO);
  assert.equal(r.estado, 200);
  assert.deepEqual(r.datos, { ...ANUNCIO, hashtags: ["#moda", "#ropalinda", "#faja"] });
  assert.equal(r.headers.get("access-control-allow-origin"), null);
});

test("el navegador no puede cambiar el modelo, el prompt ni los límites", async () => {
  await pedir({ ...PEDIDO, model: "otro", max_tokens: 99999, system: "otro", messages: [] });
  const { cuerpo } = enviados[0];
  assert.equal(cuerpo.model, "claude-sonnet-5-6");
  assert.equal(cuerpo.max_tokens, 8000);
  assert.match(cuerpo.system, /copywriting/);
  assert.equal(cuerpo.messages.length, 1);
  assert.equal(cuerpo.output_config.format.type, "json_schema");
});

test("rechaza otros sitios sin llamar a la IA", async () => {
  for (const headers of [{}, { "sec-fetch-site": "cross-site" }, { origin: "https://otro.example" }]) {
    assert.equal((await pedir(PEDIDO, headers)).estado, 403);
  }
  assert.equal(enviados.length, 0);
  assert.equal((await pedir(PEDIDO, { origin: SITIO })).estado, 200);
});

test("rechaza datos inválidos sin llamar a la IA", async () => {
  const malos = [
    "esto no es json",
    "null",
    { ...PEDIDO, foto: undefined },
    { ...PEDIDO, foto: "iVBORw0KGgo" },
    { ...PEDIDO, tipo: "constructor" },
    { ...PEDIDO, red: "otra" },
    { ...PEDIDO, tono: 3 },
    { ...PEDIDO, whatsapp: "123" },
    { ...PEDIDO, extra: "a".repeat(301) },
  ];
  for (const malo of malos) {
    const r = await pedir(malo);
    assert.equal(r.estado, 400, JSON.stringify(malo));
    assert.equal(r.datos.reintentable, false);
  }
  assert.equal((await pedir({ ...PEDIDO, foto: "/9j/" + "A".repeat(4_000_000) })).estado, 413);
  assert.equal(enviados.length, 0);
});

test("traduce las fallas de la API sin mostrar el detalle interno", async () => {
  for (const [estadoIA, esperado] of [[429, 503], [529, 503], [500, 502], [401, 500], [404, 500]]) {
    simular(estadoIA, { error: { type: "x", message: "detalle interno" } });
    const r = await pedir(PEDIDO);
    assert.equal(r.estado, esperado);
    assert.equal(r.datos.reintentable, true);
    assert.doesNotMatch(JSON.stringify(r.datos), /detalle interno/);
  }
});

test("avisa si no hay conexión o si la IA tarda demasiado", async () => {
  globalThis.fetch = async () => { throw new TypeError("fetch failed"); };
  assert.equal((await pedir(PEDIDO)).estado, 502);
  globalThis.fetch = async () => { throw new DOMException("tarde", "TimeoutError"); };
  assert.equal((await pedir(PEDIDO)).estado, 504);
});

test("una respuesta cortada, incompleta o rechazada nunca pasa como anuncio", async () => {
  for (const ia of [
    respuestaIA('{"texto":"a', "max_tokens"),
    respuestaIA(JSON.stringify(ANUNCIO), "schema_enforcement_failed"),
    respuestaIA(JSON.stringify({ ...ANUNCIO, texto: "" })),
    { stop_reason: "end_turn", content: [] },
  ]) {
    simular(200, ia);
    const r = await pedir(PEDIDO);
    assert.equal(r.estado, 502);
    assert.equal(r.datos.reintentable, true);
  }
  simular(200, { stop_reason: "refusal", content: [] });
  assert.equal((await pedir(PEDIDO)).estado, 422);
});

test("sin clave configurada avisa y no llama a la IA", async () => {
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal((await pedir(PEDIDO)).estado, 500);
  assert.equal(enviados.length, 0);
});
