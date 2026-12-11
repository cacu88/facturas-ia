import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { invoicesCsv, linesCsv, num, safeText, type Row } from "../src/lib/csv.ts";
import { sampleInvoice } from "../src/lib/fake-extractor.ts";

const row = (over: Partial<Row> = {}): Row => ({ fileName: "factura.pdf", invoice: sampleInvoice(), alerts: [], ...over });
const lines = (csv: string) => csv.split("\r\n");

describe("CSV", () => {
  test("empieza con BOM, usa ; y termina en CRLF", () => {
    const csv = invoicesCsv([row()]);
    assert.ok(csv.startsWith("﻿Archivo;Tipo;Número;"));
    assert.ok(csv.endsWith("\r\n"));
    assert.equal(lines(csv).length, 3); // encabezado, fila, línea vacía final
  });

  test("fila de factura con coma decimal y estado OK", () => {
    const fila = lines(invoicesCsv([row()]))[1];
    assert.equal(
      fila,
      "factura.pdf;e-Factura;A-001234;2026-11-28;Ferretería El Tornillo SRL;211234560019;Cliente de Ejemplo SA;;UYU;1000;220;22%: 220;1220;OK;",
    );
  });

  test("con alertas: estado Revisar y los mensajes", () => {
    const fila = lines(invoicesCsv([row({ alerts: [{ field: "total", message: "No cierra" }, { field: "date", message: "Falta la fecha" }] })]))[1];
    assert.ok(fila.endsWith(";Revisar;No cierra | Falta la fecha"));
  });

  test("comillas, ; y saltos de línea van entre comillas", () => {
    const inv = sampleInvoice();
    inv.issuer.name = 'Bar "El Sol"; sucursal\nCentro';
    const fila = invoicesCsv([row({ invoice: inv })]);
    assert.ok(fila.includes('"Bar ""El Sol""; sucursal\nCentro"'));
  });

  test("detalle de líneas: una fila por línea", () => {
    const csv = linesCsv([row()]);
    assert.deepEqual(lines(csv).slice(1, 3), [
      "factura.pdf;A-001234;Taladro percutor 600W;2;300;600",
      "factura.pdf;A-001234;Caja de tornillos 100u;4;100;400",
    ]);
  });
});

describe("inyección de fórmulas", () => {
  test("textos que empiezan con = + - @ tab o CR se neutralizan", () => {
    for (const evil of ["=1+1", "+1", "-1+cmd", "@SUM(A1)", "\t=1", "\r=1", "  =HYPERLINK(\"http://x\")", "\u00a0=1+1", "\u200b=1+1", "\ufeff@x"]) {
      assert.equal(safeText(evil), `'${evil}`, JSON.stringify(evil));
    }
    assert.equal(safeText("Normal SRL"), "Normal SRL");
    assert.equal(safeText("Factura 1=1"), "Factura 1=1");
    assert.equal(safeText(null), "");
  });

  test("un emisor malicioso sale neutralizado en la planilla", () => {
    const inv = sampleInvoice();
    inv.issuer.name = '=HYPERLINK("http://evil","click")';
    inv.lines[0].description = "@SUM(A1:A9)";
    assert.ok(invoicesCsv([row({ invoice: inv })]).includes(`;"'=HYPERLINK(""http://evil"",""click"")";`));
    assert.ok(linesCsv([row({ invoice: inv })]).includes(";'@SUM(A1:A9);"));
  });

  test("el nombre del archivo también se neutraliza", () => {
    assert.ok(lines(invoicesCsv([row({ fileName: "=evil.pdf" })]))[1].startsWith("'=evil.pdf;"));
  });

  test("los números negativos siguen siendo números", () => {
    const inv = sampleInvoice();
    inv.total = -1220.5;
    assert.ok(lines(invoicesCsv([row({ invoice: inv })]))[1].includes(";-1220,5;"));
  });
});

describe("num", () => {
  test("coma decimal, sin ruido de punto flotante, vacío si falta", () => {
    assert.equal(num(1234.5), "1234,5");
    assert.equal(num(0.1 + 0.2), "0,3");
    assert.equal(num(2.125), "2,125");
    assert.equal(num(0), "0");
    assert.equal(num(null), "");
  });
});
