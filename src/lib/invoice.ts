import { z } from "zod";

// Los datos de una factura, tal como los devuelve la IA (y como se editan en la tabla).
// Lo que no figura en el documento va en null: nunca se inventa.

const text = (max: number) => z.string().trim().max(max).nullable();
const amount = z.number().nullable();

const party = z.object({ name: text(200), taxId: text(40) });
const tax = z.object({ rate: amount, amount });
const line = z.object({ description: text(500), quantity: amount, unitPrice: amount, amount });

export const invoiceSchema = z.object({
  documentType: text(60),
  number: text(60),
  date: text(20), // AAAA-MM-DD; si viene rara, los chequeos lo avisan
  issuer: party,
  receiver: party,
  currency: text(10),
  subtotal: amount,
  taxes: z.array(tax).max(20),
  total: amount,
  lines: z.array(line).max(300),
});

export type Invoice = z.infer<typeof invoiceSchema>;
export type InvoiceLine = Invoice["lines"][number];

// null si lo que llegó no tiene la forma de una factura.
export function parseInvoice(raw: unknown): Invoice | null {
  const result = invoiceSchema.safeParse(raw);
  return result.success ? result.data : null;
}
