import { UnreadableDocument, type Extractor } from "./extractor.ts";
import type { Invoice } from "./invoice.ts";

// IA de mentira para pruebas y para desarrollar sin gastar cuota (AI_FAKE=1).
// Siempre devuelve la misma factura; marcas dentro del archivo cambian el resultado:
//   FAKE-SUM-ERROR  → el total no cierra (para probar las alertas)
//   FAKE-UNREADABLE → "no encontré una factura"

export function sampleInvoice(): Invoice {
  return {
    documentType: "e-Factura",
    number: "A-001234",
    date: "2026-11-28",
    issuer: { name: "Ferretería El Tornillo SRL", taxId: "211234560019" },
    receiver: { name: "Cliente de Ejemplo SA", taxId: null },
    currency: "UYU",
    subtotal: 1000,
    taxes: [{ rate: 22, amount: 220 }],
    total: 1220,
    lines: [
      { description: "Taladro percutor 600W", quantity: 2, unitPrice: 300, amount: 600 },
      { description: "Caja de tornillos 100u", quantity: 4, unitPrice: 100, amount: 400 },
    ],
  };
}

export const fakeExtractor: Extractor = async ({ bytes }) => {
  const content = new TextDecoder("latin1").decode(bytes);
  if (content.includes("FAKE-UNREADABLE")) throw new UnreadableDocument("sin factura");
  const invoice = sampleInvoice();
  if (content.includes("FAKE-SUM-ERROR")) invoice.total = 1250;
  return invoice;
};
