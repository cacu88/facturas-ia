import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { checkInvoice, taxIdProblem, today } from "../src/lib/checks.ts";
import { sampleInvoice } from "../src/lib/fake-extractor.ts";
import { parseInvoice } from "../src/lib/invoice.ts";

const TODAY = "2026-12-11";
const fields = (inv = sampleInvoice()) => checkInvoice(inv, TODAY).map((a) => a.field);

describe("checkInvoice", () => {
  test("una factura que cierra no tiene alertas", () => {
    assert.deepEqual(checkInvoice(sampleInvoice(), TODAY), []);
  });

  test("subtotal + impuestos distinto del total", () => {
    const inv = sampleInvoice();
    inv.total = 1250;
    const alerts = checkInvoice(inv, TODAY);
    assert.deepEqual(alerts.map((a) => a.field), ["total"]);
    assert.match(alerts[0].message, /1220\.00.*1250\.00/);
  });

  test("tolera 1 centavo de redondeo, no 2", () => {
    const inv = sampleInvoice();
    inv.total = 1220.01;
    assert.deepEqual(fields(inv), []);
    inv.total = 1220.02;
    assert.deepEqual(fields(inv), ["total"]);
  });

  test("varias tasas de IVA (22% y 10%) suman bien", () => {
    const inv = sampleInvoice();
    inv.taxes = [{ rate: 22, amount: 110 }, { rate: 10, amount: 50 }];
    inv.total = 1160;
    assert.deepEqual(fields(inv), []);
  });

  test("cantidad × precio distinto del importe marca esa línea", () => {
    const inv = sampleInvoice();
    inv.lines[1].amount = 450;
    // también deja de cerrar el subtotal
    assert.deepEqual(fields(inv), ["lines.1.amount", "subtotal"]);
  });

  test("decimales de punto flotante no dan falsas alarmas (3 × 0,1)", () => {
    const inv = sampleInvoice();
    inv.lines = [{ description: "x", quantity: 3, unitPrice: 0.1, amount: 0.3 }];
    inv.subtotal = 0.3;
    inv.taxes = [];
    inv.total = 0.3;
    assert.deepEqual(fields(inv), []);
  });

  test("líneas con IVA incluido que suman el total no se marcan", () => {
    const inv = sampleInvoice();
    inv.lines = [{ description: "Todo", quantity: 1, unitPrice: 1220, amount: 1220 }];
    assert.deepEqual(fields(inv), []);
  });

  test("si falta algún importe de línea no se compara el subtotal", () => {
    const inv = sampleInvoice();
    inv.lines[0].amount = null;
    assert.deepEqual(fields(inv), []);
  });

  test("faltan número, emisor, total y fecha", () => {
    const inv = sampleInvoice();
    inv.number = null;
    inv.issuer.name = "  ";
    inv.total = null;
    inv.date = null;
    assert.deepEqual(fields(inv), ["number", "issuer.name", "total", "date"]);
  });

  test("fechas inválidas y futuras", () => {
    for (const date of ["2026-02-30", "28/11/2026", "2026-13-01"]) {
      const inv = sampleInvoice();
      inv.date = date;
      assert.deepEqual(checkInvoice(inv, TODAY).map((a) => a.message), ["Fecha inválida"], date);
    }
    const inv = sampleInvoice();
    inv.date = "2026-12-12";
    assert.deepEqual(checkInvoice(inv, TODAY).map((a) => a.message), ["La fecha es futura"]);
    inv.date = TODAY;
    assert.deepEqual(fields(inv), []);
  });

  test("RUT con dígito verificador malo", () => {
    const inv = sampleInvoice();
    inv.issuer.taxId = "211234560018";
    inv.receiver.taxId = "21 123456 0019"; // válido aunque venga con espacios
    assert.deepEqual(fields(inv), ["issuer.taxId"]);
  });
});

describe("taxIdProblem", () => {
  test("RUT uruguayo: válido e inválido", () => {
    assert.equal(taxIdProblem("211234560019"), null);
    assert.match(taxIdProblem("211234560010")!, /RUT inválido/);
  });

  test("CUIT argentino: válido e inválido (con guiones)", () => {
    assert.equal(taxIdProblem("33-69345023-9"), null);
    assert.match(taxIdProblem("33-69345023-8")!, /CUIT inválido/);
  });

  test("todo ceros no es válido aunque la cuenta cierre", () => {
    assert.match(taxIdProblem("000000000000")!, /todos ceros/);
    assert.match(taxIdProblem("00-00000000-0")!, /todos ceros/);
  });

  test("otros formatos no se juzgan", () => {
    assert.equal(taxIdProblem("B12345678"), null);
    assert.equal(taxIdProblem("123"), null);
  });
});

describe("today", () => {
  test("usa la hora de Uruguay (UTC-3)", () => {
    assert.equal(today(new Date("2026-12-11T02:00:00Z")), "2026-12-10");
    assert.equal(today(new Date("2026-12-11T03:00:00Z")), "2026-12-11");
  });
});

describe("parseInvoice", () => {
  test("acepta la factura de ejemplo", () => {
    assert.deepEqual(parseInvoice(sampleInvoice()), sampleInvoice());
  });

  test("rechaza números como texto y campos faltantes", () => {
    assert.equal(parseInvoice({ ...sampleInvoice(), total: "1220" }), null);
    const withoutLines: Partial<ReturnType<typeof sampleInvoice>> = sampleInvoice();
    delete withoutLines.lines;
    assert.equal(parseInvoice(withoutLines), null);
    assert.equal(parseInvoice(null), null);
  });

  test("rechaza NaN e Infinity", () => {
    assert.equal(parseInvoice({ ...sampleInvoice(), total: Number.NaN }), null);
    assert.equal(parseInvoice({ ...sampleInvoice(), subtotal: Number.POSITIVE_INFINITY }), null);
  });

  test("recorta textos y listas gigantes en vez de rechazar la factura", () => {
    const line = sampleInvoice().lines[0];
    const parsed = parseInvoice({
      ...sampleInvoice(),
      number: "x".repeat(61),
      lines: Array.from({ length: 305 }, () => ({ ...line, description: "d".repeat(520) })),
    });
    assert.equal(parsed?.number?.length, 60);
    assert.equal(parsed?.lines.length, 300);
    assert.equal(parsed?.lines[0].description?.length, 500);
  });
});
