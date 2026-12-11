// Genera las facturas de ejemplo de la demo en public/samples/ (npm run samples).
// Todo es inventado: empresas, RUT/CUIT (con dígito verificador válido) y montos.
// Cada documento dice "DOCUMENTO DE EJEMPLO · datos ficticios".
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

// fileURLToPath (no .pathname): funciona aunque la carpeta tenga espacios o acentos.
const OUT = fileURLToPath(new URL("../public/samples/", import.meta.url));

// --- RUT / CUIT inventados con dígito verificador válido ---
function withCheckDigit(base: string, weights: number[]): string {
  const total = weights.reduce((s, w, i) => s + w * Number(base[i]), 0);
  const dv = 11 - (total % 11);
  if (dv === 10) throw new Error(`Base sin dígito válido: ${base}`);
  return base + (dv === 11 ? 0 : dv);
}
const rut = (base11: string) => withCheckDigit(base11, [4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
const cuit = (base10: string) => {
  const c = withCheckDigit(base10, [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]);
  return `${c.slice(0, 2)}-${c.slice(2, 10)}-${c.slice(10)}`;
};

// --- Datos ---
type Line = { description: string; quantity: number; unitPrice: number; rate: number };
type Doc = {
  file: string;
  kind: "pdf" | "photo";
  docType: string;
  number: string;
  date: string; // como se imprime (DD/MM/AAAA)
  currency: string; // símbolo impreso
  issuer: { name: string; idLabel: string; id: string; address: string };
  receiver: { name: string; idLabel: string; id: string } | null;
  lines: Line[];
  totalTypo?: number; // suma esto al total impreso (error a propósito)
};

const round2 = (n: number) => Math.round(n * 100) / 100;

const DOCS: Doc[] = [
  {
    file: "panaderia-la-espiga.pdf",
    kind: "pdf",
    docType: "e-Factura",
    number: "A-000153",
    date: "02/12/2026",
    currency: "$",
    issuer: { name: "Panadería La Espiga SRL", idLabel: "RUT", id: rut("21734582001"), address: "Av. Siempreviva 1234, Montevideo" },
    receiver: { name: "Café del Puerto SAS", idLabel: "RUT", id: rut("21590341001") },
    lines: [
      { description: "Pan flauta", quantity: 50, unitPrice: 38, rate: 10 },
      { description: "Medialunas (docena)", quantity: 12, unitPrice: 180, rate: 10 },
      { description: "Torta de chocolate", quantity: 2, unitPrice: 950, rate: 22 },
      { description: "Servicio de entrega", quantity: 1, unitPrice: 300, rate: 22 },
    ],
  },
  {
    file: "distribuidora-andina-usd.pdf",
    kind: "pdf",
    docType: "Factura A",
    number: "0003-00012845",
    date: "28/11/2026",
    currency: "US$",
    issuer: { name: "Distribuidora Andina SA", idLabel: "CUIT", id: cuit("3071245890"), address: "Calle Falsa 742, Córdoba" },
    receiver: { name: "Estudio Creativo Norte SRL", idLabel: "CUIT", id: cuit("3070998123") },
    lines: [
      { description: 'Monitor 27" 4K', quantity: 3, unitPrice: 289.9, rate: 21 },
      { description: "Teclado mecánico", quantity: 5, unitPrice: 74.5, rate: 21 },
      { description: "Cable HDMI 2 m", quantity: 10, unitPrice: 6.25, rate: 21 },
    ],
  },
  {
    file: "ticket-ferreteria-foto.png",
    kind: "photo",
    docType: "e-Ticket",
    number: "B-004417",
    date: "05/12/2026",
    currency: "$",
    issuer: { name: "Ferretería El Tornillo", idLabel: "RUT", id: rut("21456780001"), address: "Rivera 3020, Montevideo" },
    receiver: null,
    lines: [
      { description: "Tornillos 6x40 (caja)", quantity: 2, unitPrice: 145, rate: 22 },
      { description: "Cinta aisladora", quantity: 3, unitPrice: 65, rate: 22 },
      { description: "Lija N° 120", quantity: 4, unitPrice: 30, rate: 22 },
    ],
  },
  {
    file: "imprenta-con-error.pdf",
    kind: "pdf",
    docType: "e-Factura",
    number: "A-002090",
    date: "30/11/2026",
    currency: "$",
    issuer: { name: "Imprenta Rápida del Sur", idLabel: "RUT", id: rut("21318764001"), address: "Colonia 1555, Montevideo" },
    receiver: { name: "Panadería La Espiga SRL", idLabel: "RUT", id: rut("21734582001") },
    lines: [
      { description: "Tarjetas personales x500", quantity: 1, unitPrice: 1800, rate: 22 },
      { description: "Volantes A5 x1000", quantity: 1, unitPrice: 2400, rate: 22 },
    ],
    totalTypo: 100, // el total impreso dice 100 de más
  },
];

// --- HTML ---
const money = (n: number) => n.toLocaleString("es-UY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

function totals(doc: Doc) {
  const subtotal = round2(doc.lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0));
  const rates = [...new Set(doc.lines.map((l) => l.rate))].sort((a, b) => b - a);
  const taxes = rates.map((rate) => {
    const base = doc.lines.filter((l) => l.rate === rate).reduce((s, l) => s + l.quantity * l.unitPrice, 0);
    return { rate, amount: round2((base * rate) / 100) };
  });
  const total = round2(subtotal + taxes.reduce((s, t) => s + t.amount, 0));
  return { subtotal, taxes, total: round2(total + (doc.totalTypo ?? 0)) };
}

function invoiceHtml(doc: Doc): string {
  const t = totals(doc);
  const rows = doc.lines
    .map((l) => `<tr><td>${esc(l.description)}</td><td class="n">${l.quantity}</td><td class="n">${money(l.unitPrice)}</td><td class="n">${money(round2(l.quantity * l.unitPrice))}</td></tr>`)
    .join("");
  const taxRows = t.taxes.map((x) => `<tr><td>IVA ${x.rate}%</td><td class="n">${doc.currency} ${money(x.amount)}</td></tr>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    body { font: 13px/1.4 Helvetica, Arial, sans-serif; color: #1c1c1c; margin: 0; padding: 40px; }
    header { display: flex; justify-content: space-between; border-bottom: 2px solid #1c1c1c; padding-bottom: 14px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .box { border: 1px solid #999; padding: 8px 12px; text-align: right; min-width: 200px; }
    .box b { font-size: 16px; }
    .client { margin: 18px 0; padding: 10px 12px; background: #f3f3f3; }
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; border-bottom: 1px solid #1c1c1c; padding: 6px 4px; font-size: 12px; }
    td { padding: 6px 4px; border-bottom: 1px solid #e3e3e3; }
    .n { text-align: right; white-space: nowrap; }
    .totals { width: 280px; margin: 18px 0 0 auto; }
    .totals td { border: 0; padding: 3px 4px; }
    .grand td { font-weight: bold; font-size: 15px; border-top: 2px solid #1c1c1c; }
    footer { margin-top: 40px; font-size: 11px; color: #777; text-align: center; letter-spacing: .05em; }
  </style></head><body>
    <header>
      <div><h1>${esc(doc.issuer.name)}</h1>${esc(doc.issuer.address)}<br>${doc.issuer.idLabel}: ${doc.issuer.id}</div>
      <div class="box">${esc(doc.docType)}<br><b>N° ${esc(doc.number)}</b><br>Fecha: ${doc.date}</div>
    </header>
    ${doc.receiver ? `<div class="client"><b>Cliente:</b> ${esc(doc.receiver.name)} · ${doc.receiver.idLabel}: ${doc.receiver.id}</div>` : `<div class="client">Consumo final</div>`}
    <table><thead><tr><th>Descripción</th><th class="n">Cant.</th><th class="n">Precio unit.</th><th class="n">Importe</th></tr></thead><tbody>${rows}</tbody></table>
    <table class="totals">
      <tr><td>Subtotal</td><td class="n">${doc.currency} ${money(t.subtotal)}</td></tr>
      ${taxRows}
      <tr class="grand"><td>TOTAL</td><td class="n">${doc.currency} ${money(t.total)}</td></tr>
    </table>
    <footer>DOCUMENTO DE EJEMPLO · DATOS FICTICIOS · NO VÁLIDO COMO FACTURA</footer>
  </body></html>`;
}

// Ticket angosto, "fotografiado": torcido, con sombra y apenas borroso, sobre una mesa.
function photoHtml(doc: Doc): string {
  const ticket = invoiceHtml(doc)
    .replace("padding: 40px;", "padding: 0; font-family: 'Courier New', monospace; font-size: 12px;")
    .replace("<body>", '<body><div class="scene"><div class="paper">')
    .replace("</body>", "</div></div></body>");
  return ticket.replace(
    "</style>",
    `html, body { background: none; }
     .scene { position: fixed; inset: 0; background: radial-gradient(circle at 30% 20%, #b08a5a, #6e4f2e); display: flex; align-items: center; justify-content: center; }
     .paper { width: 380px; padding: 22px; background: #fffdf6; transform: rotate(-4deg); box-shadow: 8px 14px 30px rgba(0,0,0,.45); filter: blur(0.4px) contrast(.95); }
     .paper header { flex-direction: column; gap: 8px; }
     .paper .box { text-align: left; }
     </style>`,
  );
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
for (const doc of DOCS) {
  const page = await browser.newPage(doc.kind === "photo" ? { viewport: { width: 640, height: 900 }, deviceScaleFactor: 1.5 } : {});
  await page.setContent(doc.kind === "photo" ? photoHtml(doc) : invoiceHtml(doc));
  if (doc.kind === "photo") await page.screenshot({ path: OUT + doc.file });
  else await page.pdf({ path: OUT + doc.file, format: "A4", printBackground: true });
  const t = totals(doc);
  console.log(`${doc.file}: subtotal ${t.subtotal} · IVA ${t.taxes.map((x) => `${x.rate}%=${x.amount}`).join(" ")} · total impreso ${t.total}`);
  await page.close();
}
await browser.close();
