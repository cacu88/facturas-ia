import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ExtractorUnavailable, UnreadableDocument } from "../src/lib/extractor.ts";
import { sampleInvoice } from "../src/lib/fake-extractor.ts";
import { createGemini, RESPONSE_SCHEMA, SYSTEM } from "../src/lib/gemini.ts";

// Google de mentira: cada modelo responde lo que digamos, y anotamos los pedidos.
type Body = {
  systemInstruction: { parts: { text: string }[] };
  contents: { parts: unknown[] }[];
  generationConfig: Record<string, unknown>;
};
type Call = { model: string; body: Body; key: string | null };
function fakeGoogle(byModel: Record<string, () => Response | Promise<Response>>) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    const model = url.match(/models\/(.+):generateContent/)![1];
    calls.push({ model, body: JSON.parse(String(init.body)), key: new Headers(init.headers).get("x-goog-api-key") });
    return byModel[model]();
  }) as typeof fetch;
  return { fetcher, calls };
}
const json = (value: unknown, extraParts: object[] = []) => () =>
  Response.json({ candidates: [{ content: { parts: [...extraParts, { text: JSON.stringify(value) }] } }] });
const status = (n: number) => () => new Response("{}", { status: n });
const invoiceJson = { isInvoice: true, ...sampleInvoice() };
const FILE = { bytes: new TextEncoder().encode("%PDF-1.7 hola"), type: "application/pdf" as const };

describe("Gemini", () => {
  test("arma el pedido: archivo en base64, instrucciones, JSON con esquema y la clave en el header", async () => {
    const g = fakeGoogle({ a: json(invoiceJson) });
    const invoice = await createGemini("CLAVE", ["a"], g.fetcher)(FILE);
    assert.deepEqual(invoice, sampleInvoice());
    const { body, key } = g.calls[0];
    assert.equal(key, "CLAVE");
    assert.equal(body.systemInstruction.parts[0].text, SYSTEM);
    assert.deepEqual(body.contents[0].parts[0], { inlineData: { mimeType: "application/pdf", data: Buffer.from("%PDF-1.7 hola").toString("base64") } });
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    assert.deepEqual(body.generationConfig.responseSchema, RESPONSE_SCHEMA);
    assert.equal(body.generationConfig.temperature, undefined); // Gemini 3: valor por defecto
  });

  test("razonamiento por modelo: 'minimal' en flash-lite, 'low' en el resto (3.8-flash no acepta 'minimal')", async () => {
    const g = fakeGoogle({ "gemini-3.5-flash-lite": status(503), "gemini-3.8-flash": json(invoiceJson) });
    await createGemini("K", ["gemini-3.5-flash-lite", "gemini-3.8-flash"], g.fetcher)(FILE);
    assert.deepEqual(
      g.calls.map((c) => [c.model, c.body.generationConfig.thinkingConfig]),
      [
        ["gemini-3.5-flash-lite", { thinkingLevel: "minimal" }],
        ["gemini-3.8-flash", { thinkingLevel: "low" }],
      ],
    );
  });

  test("404 (el modelo ya no existe) → prueba el siguiente", async () => {
    const g = fakeGoogle({ a: status(404), b: json(invoiceJson) });
    await createGemini("K", ["a", "b"], g.fetcher)(FILE);
    assert.deepEqual(g.calls.map((c) => c.model), ["a", "b"]);
  });

  test("JSON cortado por MAX_TOKENS → 'demasiado larga', sin probar otro modelo", async () => {
    const g = fakeGoogle({
      a: () => Response.json({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: '{"isInvoice": true, "lines": [' }] } }] }),
      b: json(invoiceJson),
    });
    await assert.rejects(createGemini("K", ["a", "b"], g.fetcher)(FILE), (e) => e instanceof UnreadableDocument && /demasiado larga/.test(e.userMessage));
    assert.equal(g.calls.length, 1);
  });

  test("bloqueado por filtros (SAFETY o promptFeedback) → no se pudo procesar", async () => {
    const safety = fakeGoogle({ a: () => Response.json({ candidates: [{ finishReason: "SAFETY" }] }) });
    await assert.rejects(createGemini("K", ["a"], safety.fetcher)(FILE), (e) => e instanceof UnreadableDocument && /no quiso procesar/.test(e.userMessage));
    const blocked = fakeGoogle({ a: () => Response.json({ promptFeedback: { blockReason: "OTHER" } }) });
    await assert.rejects(createGemini("K", ["a"], blocked.fetcher)(FILE), UnreadableDocument);
  });

  test("el esquema exige todos los campos y permite null en textos y montos", () => {
    assert.deepEqual(RESPONSE_SCHEMA.required, ["isInvoice", "documentType", "number", "date", "issuer", "receiver", "currency", "subtotal", "taxes", "total", "lines"]);
    assert.deepEqual((RESPONSE_SCHEMA.properties as Record<string, unknown>).total, { type: "NUMBER", nullable: true });
  });

  test("ignora las partes de 'razonamiento' del modelo", async () => {
    const g = fakeGoogle({ a: json(invoiceJson, [{ text: "pensando...", thought: true }]) });
    assert.equal((await createGemini("K", ["a"], g.fetcher)(FILE)).number, "A-001234");
  });

  test("503 o 429 → prueba el siguiente modelo", async () => {
    const g = fakeGoogle({ a: status(503), b: status(429), c: json(invoiceJson) });
    await createGemini("K", ["a", "b", "c"], g.fetcher)(FILE);
    assert.deepEqual(g.calls.map((c) => c.model), ["a", "b", "c"]);
  });

  test("sin red o timeout → siguiente modelo; si todos fallan, 'no disponible'", async () => {
    const g = fakeGoogle({
      a: () => Promise.reject(Object.assign(new Error("timeout"), { name: "TimeoutError" })),
      b: status(500),
    });
    await assert.rejects(createGemini("K", ["a", "b"], g.fetcher)(FILE), ExtractorUnavailable);
  });

  test("200 con un cuerpo que no es JSON → prueba el respaldo (no 500)", async () => {
    const g = fakeGoogle({ a: () => new Response('{"candidates": [', { status: 200 }), b: json(invoiceJson) });
    assert.equal((await createGemini("K", ["a", "b"], g.fetcher)(FILE)).number, "A-001234");
    assert.deepEqual(g.calls.map((c) => c.model), ["a", "b"]);
    // Si es el único modelo: "no disponible" (503), no un error interno.
    const only = fakeGoogle({ a: () => new Response("<html>error</html>", { status: 200 }) });
    await assert.rejects(createGemini("K", ["a"], only.fetcher)(FILE), ExtractorUnavailable);
  });

  test("respuesta vacía → siguiente modelo", async () => {
    const g = fakeGoogle({ a: () => Response.json({ candidates: [] }), b: json(invoiceJson) });
    await createGemini("K", ["a", "b"], g.fetcher)(FILE);
    assert.equal(g.calls.length, 2);
  });

  test("clave mala (400/403) → error normal, sin probar otros modelos", async () => {
    const g = fakeGoogle({ a: status(403), b: json(invoiceJson) });
    await assert.rejects(createGemini("K", ["a", "b"], g.fetcher)(FILE), (e) => !(e instanceof ExtractorUnavailable) && /403/.test(String(e)));
    assert.equal(g.calls.length, 1);
  });

  test("no es una factura → 'no se pudo leer'", async () => {
    const g = fakeGoogle({ a: json({ ...invoiceJson, isInvoice: false }) });
    await assert.rejects(createGemini("K", ["a"], g.fetcher)(FILE), UnreadableDocument);
  });

  test("JSON roto o con forma inesperada → 'no se pudo leer'", async () => {
    const broken = fakeGoogle({ a: () => Response.json({ candidates: [{ content: { parts: [{ text: "{no es json" }] } }] }) });
    await assert.rejects(createGemini("K", ["a"], broken.fetcher)(FILE), UnreadableDocument);
    const wrong = fakeGoogle({ a: json({ ...invoiceJson, total: "mil" }) });
    await assert.rejects(createGemini("K", ["a"], wrong.fetcher)(FILE), UnreadableDocument);
  });

  test("respeta el presupuesto de tiempo: sin tiempo no prueba otro modelo", async () => {
    const g = fakeGoogle({ a: status(503), b: json(invoiceJson) });
    // Presupuesto de 1 s: menos que el mínimo para un intento.
    await assert.rejects(createGemini("K", ["a", "b"], g.fetcher, 1_000)(FILE), ExtractorUnavailable);
    assert.equal(g.calls.length, 0);
  });
});
