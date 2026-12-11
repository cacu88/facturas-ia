import { createClient } from "@libsql/client";
import { today } from "./checks.ts";
import type { Extractor } from "./extractor.ts";
import { fakeExtractor } from "./fake-extractor.ts";
import { createGemini } from "./gemini.ts";
import type { RequestQuota } from "./extract-handler.ts";
import { clientIp, createQuota, hashIp, type Quota } from "./usage.ts";

// Arma las piezas según el entorno (variables en .env.local o en Vercel):
//   AI_FAKE=1            → IA de mentira y sin cupo (pruebas y desarrollo)
//   GEMINI_API_KEY       → IA real
//   DATABASE_URL (+ DATABASE_AUTH_TOKEN) → base del cupo diario (Turso, o file:local.db)
//   QUOTA_SALT           → sal para no guardar IPs (obligatoria con IA real)
// Si falta algo, devuelve null: la ruta responde 500 ANTES de descontar cupo o llamar a la IA.

const fake = () => process.env.AI_FAKE === "1";

export function getExtractor(): Extractor | null {
  if (fake()) return fakeExtractor;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return missing("GEMINI_API_KEY");
  return createGemini(key);
}

let quota: Quota | undefined; // una conexión por instancia

export function getQuota(): RequestQuota | null {
  const url = process.env.DATABASE_URL;
  if (!url) return fake() ? { take: async () => "ok", refund: async () => {} } : missing("DATABASE_URL");
  const salt = process.env.QUOTA_SALT;
  // Sin sal, el resumen de una IP se podría adivinar probando todas.
  if (!salt && !fake()) return missing("QUOTA_SALT");
  quota ??= createQuota(createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined }));
  const key = (request: Request) => hashIp(clientIp(request.headers), salt ?? "");
  return {
    take: (request) => quota!.take(key(request), today()),
    refund: (request) => quota!.refund(key(request), today()),
  };
}

function missing(name: string): null {
  console.error(`Falta la variable de entorno ${name}`);
  return null;
}
