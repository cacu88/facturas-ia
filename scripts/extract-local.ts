// Prueba la IA real con las facturas de ejemplo (npm run extract:local [archivo...]).
// Lee GEMINI_API_KEY de .env.local (nunca la muestra). Gasta cuota de Gemini: 1 pedido por archivo.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkInvoice, today } from "../src/lib/checks.ts";
import { detectType } from "../src/lib/file-check.ts";
import { createGemini } from "../src/lib/gemini.ts";

const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error("Falta GEMINI_API_KEY en .env.local");
  process.exit(1);
}

const dir = fileURLToPath(new URL("../public/samples/", import.meta.url));
const files = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(dir).sort();
const extract = createGemini(key);

for (const name of files) {
  const bytes = new Uint8Array(readFileSync(dir + name));
  const type = detectType(bytes);
  if (!type) {
    console.log(`\n✗ ${name}: tipo no soportado`);
    continue;
  }
  const start = Date.now();
  try {
    const invoice = await extract({ bytes, type });
    const alerts = checkInvoice(invoice, today());
    console.log(`\n${alerts.length ? "⚠" : "✓"} ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
    console.log(JSON.stringify(invoice, null, 2));
    for (const a of alerts) console.log(`  ⚠ ${a.field}: ${a.message}`);
  } catch (error) {
    console.log(`\n✗ ${name}: ${error instanceof Error ? `${error.constructor.name}: ${error.message}` : error}`);
  }
}
