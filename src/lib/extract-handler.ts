import { checkInvoice } from "./checks.ts";
import { ExtractorUnavailable, UnreadableDocument, type Extractor } from "./extractor.ts";
import { checkFile, MAX_BYTES } from "./file-check.ts";
import type { QuotaResult } from "./usage.ts";

// POST /api/extract: recibe UN archivo (multipart, campo "file"),
// lo controla, se lo pasa a la IA y devuelve la factura + las alertas.
// No se guarda nada: ni el archivo ni el resultado.

// quota: descuenta una factura del cupo diario de quien llama (ver usage.ts).
export type ExtractDeps = { extractor: Extractor; today: () => string; quota: (request: Request) => Promise<QuotaResult> };

const QUOTA_MESSAGES: Record<Exclude<QuotaResult, "ok">, string> = {
  ip: "Llegaste al límite de la demo por hoy (20 facturas). Volvé mañana.",
  global: "La demo llegó a su límite de hoy. Volvé mañana.",
};

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function handleExtract(request: Request, deps: ExtractDeps): Promise<Response> {
  // Corte temprano si el pedido ya avisa que es enorme (el multipart suma unos pocos KB).
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES + 64 * 1024) return fail(413, "El archivo pesa más de 4 MB");

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return fail(400, "Falta el archivo");
  if (file.size > MAX_BYTES) return fail(413, "El archivo pesa más de 4 MB");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = checkFile(bytes);
  if (!checked.ok) return fail(checked.status, checked.error);

  try {
    // El cupo se descuenta acá: después de validar el archivo y antes de la IA.
    const quota = await deps.quota(request);
    if (quota !== "ok") return fail(429, QUOTA_MESSAGES[quota]);

    const invoice = await deps.extractor({ bytes, type: checked.type });
    return Response.json({ invoice, alerts: checkInvoice(invoice, deps.today()) });
  } catch (error) {
    if (error instanceof ExtractorUnavailable) return fail(503, "La IA está ocupada. Probá de nuevo en un minuto.");
    if (error instanceof UnreadableDocument) return fail(422, "No encontré una factura legible en este archivo.");
    console.error("Error extrayendo factura", error);
    return fail(500, "Algo falló. Probá de nuevo.");
  }
}
