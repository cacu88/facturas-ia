import type { Invoice } from "./invoice.ts";

// Chequeos automáticos: lo que un contador revisaría a mano.
// No corrigen nada: marcan el campo para que una persona lo mire ("Revisar").

export type Alert = { field: string; message: string };

const cents = (n: number) => Math.round(n * 100);
// Se tolera 1 centavo de diferencia por redondeo.
const differs = (a: number, b: number) => Math.abs(cents(a) - cents(b)) > 1;
const money = (n: number) => n.toFixed(2);
const blank = (s: string | null) => s === null || s.trim() === "";
const sum = (values: number[]) => values.reduce((total, n) => total + n, 0);

// Fecha de hoy en Uruguay, AAAA-MM-DD.
export function today(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Montevideo" }).format(now);
}

function isRealDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

// Dígito verificador "módulo 11" (RUT de Uruguay y CUIT de Argentina).
// Devuelve 10 cuando el número no puede ser válido.
function mod11(digits: string, weights: number[]): number {
  const total = sum(weights.map((w, i) => w * Number(digits[i])));
  const dv = 11 - (total % 11);
  return dv === 11 ? 0 : dv;
}

// Si el número parece un RUT (12 dígitos) o un CUIT (11) y su dígito no cierra, dice por qué.
export function taxIdProblem(id: string): string | null {
  const d = id.replace(/\D/g, "");
  // Todo ceros "cierra" la cuenta (0 = 0) pero no es un número real.
  if ((d.length === 11 || d.length === 12) && /^0+$/.test(d)) return "Identificador inválido: son todos ceros";
  if (d.length === 12) {
    const dv = mod11(d, [4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
    return dv !== 10 && dv === Number(d[11]) ? null : "RUT inválido: el dígito verificador no coincide";
  }
  if (d.length === 11) {
    const dv = mod11(d, [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]);
    return dv !== 10 && dv === Number(d[10]) ? null : "CUIT inválido: el dígito verificador no coincide";
  }
  return null;
}

export function checkInvoice(inv: Invoice, todayIso: string): Alert[] {
  const alerts: Alert[] = [];
  const add = (field: string, message: string) => alerts.push({ field, message });

  if (blank(inv.number)) add("number", "Falta el número de factura");
  if (blank(inv.issuer.name)) add("issuer.name", "Falta el emisor");
  if (inv.total === null) add("total", "Falta el total");

  if (blank(inv.date)) add("date", "Falta la fecha");
  else if (!isRealDate(inv.date!)) add("date", "Fecha inválida");
  else if (inv.date! > todayIso) add("date", "La fecha es futura");

  for (const [field, id] of [["issuer.taxId", inv.issuer.taxId], ["receiver.taxId", inv.receiver.taxId]] as const) {
    const problem = id ? taxIdProblem(id) : null;
    if (problem) add(field, problem);
  }

  // Subtotal + impuestos = total
  if (inv.subtotal !== null && inv.total !== null) {
    const taxes = sum(inv.taxes.map((t) => t.amount ?? 0));
    const expected = inv.subtotal + taxes;
    if (differs(expected, inv.total)) {
      add("total", `Subtotal + impuestos da ${money(expected)}, pero el total dice ${money(inv.total)}`);
    }
  }

  // Cantidad × precio = importe, en cada línea
  inv.lines.forEach((l, i) => {
    if (l.quantity !== null && l.unitPrice !== null && l.amount !== null && differs(l.quantity * l.unitPrice, l.amount)) {
      add(`lines.${i}.amount`, `Línea ${i + 1}: ${l.quantity} × ${money(l.unitPrice)} da ${money(l.quantity * l.unitPrice)}, pero el importe dice ${money(l.amount)}`);
    }
  });

  // Las líneas suman el subtotal (o el total, si los importes ya incluyen impuestos)
  const amounts = inv.lines.map((l) => l.amount);
  if (amounts.length > 0 && amounts.every((a) => a !== null) && inv.subtotal !== null) {
    const linesTotal = sum(amounts as number[]);
    const matchesTotal = inv.total !== null && !differs(linesTotal, inv.total);
    if (differs(linesTotal, inv.subtotal) && !matchesTotal) {
      add("subtotal", `Las líneas suman ${money(linesTotal)}, pero el subtotal dice ${money(inv.subtotal)}`);
    }
  }

  return alerts;
}
