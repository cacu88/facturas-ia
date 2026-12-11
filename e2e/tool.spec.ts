import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

// Archivos de prueba armados en memoria. La IA de mentira (AI_FAKE=1) devuelve
// siempre la misma factura; marcas dentro del archivo cambian el resultado.
const pdf = (name: string, body = "") => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.from(`%PDF-1.7\n${body}\n%%EOF`),
});

async function upload(page: Page, ...files: ReturnType<typeof pdf>[]) {
  await page.getByLabel("Elegir facturas").setInputFiles(files);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("sube una factura que cierra: queda OK con sus datos", async ({ page }) => {
  await upload(page, pdf("factura.pdf"));
  const card = page.getByRole("article", { name: "factura.pdf" });
  await expect(card.getByText("OK", { exact: true })).toBeVisible();
  await expect(card.getByLabel("Número")).toHaveValue("A-001234");
  await expect(card.getByLabel("Emisor", { exact: true })).toHaveValue("Ferretería El Tornillo SRL");
  await expect(card.getByLabel("Total", { exact: true })).toHaveValue("1220");
  await expect(page.getByText("1 factura · todo cierra")).toBeVisible();
});

test("una factura que no cierra se marca y se arregla editando el total", async ({ page }) => {
  await upload(page, pdf("mal.pdf", "FAKE-SUM-ERROR"));
  const card = page.getByRole("article", { name: "mal.pdf" });
  await expect(card.getByText("Revisar", { exact: true })).toBeVisible();
  await expect(card.getByRole("list", { name: "Alertas" })).toContainText("Subtotal + impuestos da 1220.00, pero el total dice 1250.00");
  const total = card.getByLabel("Total", { exact: true });
  await expect(total).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("1 factura · 1 para revisar")).toBeVisible();

  await total.fill("1.220,00");
  await expect(card.getByText("OK", { exact: true })).toBeVisible();
  await expect(card.getByRole("list", { name: "Alertas" })).toBeHidden();
  await expect(total).not.toHaveAttribute("aria-invalid");
});

test("un monto ilegible deja la factura en Revisar (también en la planilla) hasta corregirlo", async ({ page }) => {
  await upload(page, pdf("factura.pdf"));
  const card = page.getByRole("article", { name: "factura.pdf" });
  const total = card.getByLabel("Total", { exact: true });
  await total.fill("mil doscientos");
  await expect(total).toHaveAttribute("aria-invalid", "true");
  await expect(card.getByText("Revisar", { exact: true })).toBeVisible();
  await expect(card.getByRole("list", { name: "Alertas" })).toContainText("Hay un monto que no se entiende");

  const [planilla] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Descargar planilla" }).click()]);
  expect(await readFile((await planilla.path())!, "utf-8")).toContain(";Revisar;Hay un monto que no se entiende");

  await total.fill("1220");
  await expect(card.getByText("OK", { exact: true })).toBeVisible();
});

test("una línea cuya cuenta no cierra marca su importe", async ({ page }) => {
  await upload(page, pdf("factura.pdf"));
  const card = page.getByRole("article", { name: "factura.pdf" });
  await card.getByLabel("Línea 2 cantidad").fill("5");
  await expect(card.getByLabel("Línea 2 importe")).toHaveAttribute("aria-invalid", "true");
  await expect(card.getByRole("list", { name: "Alertas" })).toContainText("Línea 2: 5 × 100.00 da 500.00, pero el importe dice 400.00");
});

test("descarga la planilla y el detalle con los datos editados", async ({ page }) => {
  await upload(page, pdf("factura.pdf"));
  const card = page.getByRole("article", { name: "factura.pdf" });
  await card.getByLabel("Emisor", { exact: true }).fill("=HYPERLINK(\"http://x\")");

  const [planilla] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Descargar planilla" }).click()]);
  expect(planilla.suggestedFilename()).toBe("facturas.csv");
  const csv = await readFile((await planilla.path())!, "utf-8");
  expect(csv.startsWith("﻿Archivo;Tipo;Número;")).toBe(true);
  expect(csv).toContain("factura.pdf;e-Factura;A-001234;2026-11-28;\"'=HYPERLINK(\"\"http://x\"\")\";");
  expect(csv).toContain(";1220;OK;");

  const [detalle] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Descargar detalle" }).click()]);
  expect(await readFile((await detalle.path())!, "utf-8")).toContain("factura.pdf;A-001234;Taladro percutor 600W;2;300;600");
});

test("un archivo que no es factura muestra el error en su tarjeta", async ({ page }) => {
  await page.getByLabel("Elegir facturas").setInputFiles({ name: "nota.pdf", mimeType: "application/pdf", buffer: Buffer.from("hola, no soy un PDF") });
  const card = page.getByRole("article", { name: "nota.pdf" });
  await expect(card.getByText("Error", { exact: true })).toBeVisible();
  await expect(card).toContainText("Solo se aceptan PDF, JPG, PNG o WEBP");
  // Sin facturas leídas no aparecen los botones de descarga.
  await expect(page.getByRole("button", { name: "Descargar planilla" })).toBeHidden();
});

test("varios archivos a la vez: se procesan todos y se pueden quitar", async ({ page }) => {
  await upload(page, pdf("a.pdf"), pdf("b.pdf", "FAKE-SUM-ERROR"), pdf("c.pdf", "FAKE-UNREADABLE"));
  await expect(page.getByRole("article", { name: "a.pdf" }).getByText("OK", { exact: true })).toBeVisible();
  await expect(page.getByRole("article", { name: "b.pdf" }).getByText("Revisar", { exact: true })).toBeVisible();
  await expect(page.getByRole("article", { name: "c.pdf" })).toContainText("No encontré una factura legible");
  await expect(page.getByText("2 facturas · 1 para revisar")).toBeVisible();

  await page.getByRole("button", { name: "Quitar b.pdf" }).click();
  await expect(page.getByRole("article", { name: "b.pdf" })).toBeHidden();
  await expect(page.getByText("1 factura · todo cierra")).toBeVisible();
});

test("más de 10 archivos: procesa 10 y avisa", async ({ page }) => {
  await upload(page, ...Array.from({ length: 11 }, (_, i) => pdf(`f${i + 1}.pdf`)));
  await expect(page.getByRole("status").filter({ hasText: "hasta 10 facturas" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(10);
  await expect(page.getByText("10 facturas · todo cierra")).toBeVisible();
  await expect(page.getByLabel("Elegir facturas")).toBeDisabled();
});

test("los botones de ejemplo cargan la factura como si se hubiera subido", async ({ page }) => {
  await page.getByRole("button", { name: "Ticket · foto torcida" }).click();
  await expect(page.getByRole("article", { name: "ticket-ferreteria-foto.png" }).getByText("OK", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Panadería · IVA 22% y 10%" }).click();
  await expect(page.getByText("2 facturas · todo cierra")).toBeVisible();
});

test("dos tandas seguidas (8 + 5) no pasan de 10", async ({ page }) => {
  await upload(page, ...Array.from({ length: 8 }, (_, i) => pdf(`a${i + 1}.pdf`)));
  await upload(page, ...Array.from({ length: 5 }, (_, i) => pdf(`b${i + 1}.pdf`)));
  await expect(page.getByText("10 facturas · todo cierra")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(10);
  await expect(page.getByRole("status").filter({ hasText: "hasta 10 facturas" })).toBeVisible();

  // Al quitar una, se puede sumar otra.
  await page.getByRole("button", { name: "Quitar a1.pdf" }).click();
  await upload(page, pdf("nueva.pdf"));
  await expect(page.getByRole("article", { name: "nueva.pdf" }).getByText("OK", { exact: true })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(10);
});
