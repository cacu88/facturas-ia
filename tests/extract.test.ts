import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { handleExtract } from "../src/lib/extract-handler.ts";
import { ExtractorUnavailable, UnreadableDocument, type Extractor } from "../src/lib/extractor.ts";
import { fakeExtractor } from "../src/lib/fake-extractor.ts";
import { checkFile, detectType, MAX_BYTES } from "../src/lib/file-check.ts";
import type { QuotaResult } from "../src/lib/usage.ts";

const enc = (s: string) => new TextEncoder().encode(s);
const pdf = (body = "") => enc(`%PDF-1.7\n${body}\n%%EOF`);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

function upload(bytes: Uint8Array<ArrayBuffer> | null, name = "factura.pdf", headers: Record<string, string> = {}) {
  const form = new FormData();
  if (bytes) form.set("file", new File([bytes], name));
  return new Request("http://local/api/extract", { method: "POST", body: form, headers });
}

const run = async (
  request: Request,
  extractor: Extractor = fakeExtractor,
  take: () => Promise<QuotaResult> = async () => "ok",
  refund: () => Promise<void> = async () => {},
) => {
  const res = await handleExtract(request, { extractor, quota: { take, refund }, today: () => "2026-12-11" });
  return { status: res.status, body: await res.json() };
};

describe("detectType / checkFile", () => {
  test("reconoce PDF, PNG, JPG y WEBP por sus primeros bytes", () => {
    assert.equal(detectType(pdf()), "application/pdf");
    assert.equal(detectType(PNG), "image/png");
    assert.equal(detectType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
    assert.equal(detectType(enc("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
  });

  test("rechaza archivos vacíos, de otro tipo y un .exe renombrado a .pdf", () => {
    assert.equal(checkFile(new Uint8Array()).ok, false);
    assert.equal(checkFile(enc("<html>no</html>")).ok, false);
    assert.equal(checkFile(enc("MZ\x90\0 ejecutable")).ok, false);
    assert.equal(checkFile(enc("RIFF\0\0\0\0WAVE")).ok, false);
  });

  test("4 MB pasa, 4 MB + 1 byte no", () => {
    const big = new Uint8Array(MAX_BYTES + 1);
    big.set(pdf());
    assert.equal(checkFile(big.subarray(0, MAX_BYTES)).ok, true);
    assert.deepEqual(checkFile(big), { ok: false, status: 413, error: "El archivo pesa más de 4 MB" });
  });
});

describe("POST /api/extract", () => {
  test("devuelve la factura y sin alertas si cierra", async () => {
    const { status, body } = await run(upload(pdf()));
    assert.equal(status, 200);
    assert.equal(body.invoice.number, "A-001234");
    assert.deepEqual(body.alerts, []);
  });

  test("las alertas de los chequeos vienen en la respuesta", async () => {
    const { status, body } = await run(upload(pdf("FAKE-SUM-ERROR")));
    assert.equal(status, 200);
    assert.deepEqual(body.alerts.map((a: { field: string }) => a.field), ["total"]);
  });

  test("acepta una foto PNG", async () => {
    assert.equal((await run(upload(PNG, "foto.png"))).status, 200);
  });

  test("sin archivo o con un pedido que no es multipart: 400", async () => {
    assert.equal((await run(upload(null))).status, 400);
    const notForm = new Request("http://local/api/extract", { method: "POST", body: "hola" });
    assert.equal((await run(notForm)).status, 400);
  });

  test("un .exe renombrado a .pdf: 415 y la IA no se llama", async () => {
    let called = false;
    const spy: Extractor = async (f) => ((called = true), fakeExtractor(f));
    const { status, body } = await run(upload(enc("MZ ejecutable"), "factura.pdf"), spy);
    assert.equal(status, 415);
    assert.match(body.error, /PDF, JPG, PNG o WEBP/);
    assert.equal(called, false);
  });

  test("archivo de más de 4 MB: 413 sin leerlo", async () => {
    const big = new Uint8Array(MAX_BYTES + 1);
    big.set(pdf());
    assert.equal((await run(upload(big))).status, 413);
  });

  test("content-length enorme: 413 antes de leer el cuerpo", async () => {
    const req = upload(pdf(), "f.pdf", { "content-length": String(50 * 1024 * 1024) });
    assert.equal((await run(req)).status, 413);
  });

  test("IA ocupada: 503 con 'probá en un minuto'", async () => {
    const busy: Extractor = async () => {
      throw new ExtractorUnavailable("503");
    };
    let refunded = 0;
    const { status, body } = await run(upload(pdf()), busy, undefined, async () => void refunded++);
    assert.equal(status, 503);
    assert.match(body.error, /un minuto/);
    assert.equal(refunded, 1); // no es culpa de quien subió: se le devuelve el lugar
  });

  test("si devolver el cupo falla, igual responde 503", async () => {
    const busy: Extractor = async () => {
      throw new ExtractorUnavailable("503");
    };
    const original = console.error;
    console.error = () => {};
    try {
      const { status } = await run(upload(pdf()), busy, undefined, async () => {
        throw new Error("Turso no responde");
      });
      assert.equal(status, 503);
    } finally {
      console.error = original;
    }
  });

  test("la IA leyó y el documento no sirve (422) o salió bien: no se devuelve el cupo", async () => {
    let refunded = 0;
    const refund = async () => void refunded++;
    const unreadable: Extractor = async () => {
      throw new UnreadableDocument("no es factura", "No parece una factura.");
    };
    assert.equal((await run(upload(pdf()), unreadable, undefined, refund)).status, 422);
    assert.equal((await run(upload(pdf()), fakeExtractor, undefined, refund)).status, 200);
    assert.equal(refunded, 0);
  });

  test("cupo agotado (por persona o global): 429 y la IA no se llama", async () => {
    let called = false;
    const spy: Extractor = async (f) => ((called = true), fakeExtractor(f));
    const ip = await run(upload(pdf()), spy, async () => "ip");
    assert.equal(ip.status, 429);
    assert.match(ip.body.error, /20 facturas/);
    const global = await run(upload(pdf()), spy, async () => "global");
    assert.equal(global.status, 429);
    assert.match(global.body.error, /límite de hoy/);
    assert.equal(called, false);
  });

  test("un archivo inválido no descuenta cupo", async () => {
    let counted = 0;
    const quota = async () => (counted++, "ok" as const);
    await run(upload(enc("MZ ejecutable")), fakeExtractor, quota);
    await run(upload(null), fakeExtractor, quota);
    assert.equal(counted, 0);
    await run(upload(pdf()), fakeExtractor, quota);
    assert.equal(counted, 1);
  });

  test("si la base del cupo falla: 500 sin detalles y sin llamar a la IA", async () => {
    let called = false;
    const spy: Extractor = async (f) => ((called = true), fakeExtractor(f));
    const original = console.error;
    console.error = () => {};
    try {
      const { status, body } = await run(upload(pdf()), spy, async () => {
        throw new Error("libsql: token XYZ inválido");
      });
      assert.equal(status, 500);
      assert.doesNotMatch(JSON.stringify(body), /XYZ/);
      assert.equal(called, false);
    } finally {
      console.error = original;
    }
  });

  test("documento sin factura: 422", async () => {
    assert.equal((await run(upload(pdf("FAKE-UNREADABLE")))).status, 422);
  });

  test("error inesperado: 500 sin mostrar detalles internos", async () => {
    const broken: Extractor = async () => {
      throw new Error("clave secreta XYZ");
    };
    const original = console.error;
    console.error = () => {};
    try {
      const { status, body } = await run(upload(pdf()), broken);
      assert.equal(status, 500);
      assert.doesNotMatch(JSON.stringify(body), /XYZ/);
    } finally {
      console.error = original;
    }
  });
});
