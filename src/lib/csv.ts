import type { Alert } from "./checks.ts";
import type { Invoice } from "./invoice.ts";

// Planillas CSV que abren bien en Excel en español: UTF-8 con BOM (tildes),
// separador ";" y coma decimal. Sin librerías.

export type Row = { fileName: string; invoice: Invoice; alerts: Alert[] };

const BOM = "\uFEFF";
const SEP = ";";
const EOL = "\r\n";

// Un texto que empieza con = + - @ (o tab/enter) Excel lo ejecuta como fórmula.
// Viene de un documento subido por cualquiera: se neutraliza con ' adelante.
export function safeText(value: string | null): string {
  if (value === null) return "";
  // \s ya incluye espacios Unicode (espacio duro, BOM...); se suma el de ancho cero.
  return /^[\t\r]|^[\s\u200b]*[=+\-@]/.test(value) ? `'${value}` : value;
}

// Los números salen como números (sin ' adelante, aunque sean negativos), con coma decimal.
export function num(value: number | null): string {
  if (value === null) return "";
  return String(Number(value.toFixed(4))).replace(".", ",");
}

function cell(value: string): string {
  return /[";\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function toCsv(header: string[], rows: string[][]): string {
  return BOM + [header, ...rows].map((r) => r.map(cell).join(SEP)).join(EOL) + EOL;
}

const taxDetail = (inv: Invoice) =>
  inv.taxes.map((t) => `${t.rate === null ? "?" : num(t.rate)}%: ${num(t.amount)}`).join(" | ");

// Una fila por factura.
export function invoicesCsv(rows: Row[]): string {
  const header = ["Archivo", "Tipo", "Número", "Fecha", "Emisor", "RUT emisor", "Receptor", "RUT receptor", "Moneda", "Subtotal", "Impuestos", "Detalle impuestos", "Total", "Estado", "Alertas"];
  return toCsv(
    header,
    rows.map(({ fileName, invoice: i, alerts }) => [
      safeText(fileName),
      safeText(i.documentType),
      safeText(i.number),
      safeText(i.date),
      safeText(i.issuer.name),
      safeText(i.issuer.taxId),
      safeText(i.receiver.name),
      safeText(i.receiver.taxId),
      safeText(i.currency),
      num(i.subtotal),
      i.taxes.length ? num(i.taxes.reduce((s, t) => s + (t.amount ?? 0), 0)) : "",
      safeText(taxDetail(i)),
      num(i.total),
      alerts.length ? "Revisar" : "OK",
      safeText(alerts.map((a) => a.message).join(" | ")),
    ]),
  );
}

// Una fila por línea de detalle, con el número de factura para cruzar.
export function linesCsv(rows: Row[]): string {
  const header = ["Archivo", "Número", "Descripción", "Cantidad", "Precio unitario", "Importe"];
  return toCsv(
    header,
    rows.flatMap(({ fileName, invoice: i }) =>
      i.lines.map((l) => [safeText(fileName), safeText(i.number), safeText(l.description), num(l.quantity), num(l.unitPrice), num(l.amount)]),
    ),
  );
}
