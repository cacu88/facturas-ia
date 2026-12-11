import { createClient } from "@libsql/client";
import { today } from "./checks.ts";
import type { Extractor } from "./extractor.ts";
import { fakeExtractor } from "./fake-extractor.ts";
import { createGemini } from "./gemini.ts";
import { clientIp, createQuota, hashIp, type Quota, type QuotaResult } from "./usage.ts";

// Arma las piezas según el entorno (variables en .env.local o en Vercel):
//   AI_FAKE=1            → IA de mentira y sin cupo (pruebas y desarrollo)
//   GEMINI_API_KEY       → IA real
//   DATABASE_URL (+ DATABASE_AUTH_TOKEN) → base del cupo diario (Turso, o file:local.db)
//   QUOTA_SALT           → sal para no guardar IPs

const fake = () => process.env.AI_FAKE === "1";

export function getExtractor(): Extractor {
  if (fake()) return fakeExtractor;
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return async () => {
      throw new Error("Falta GEMINI_API_KEY");
    };
  }
  return createGemini(key);
}

let quota: Quota | undefined; // una conexión por instancia

export function getQuota(): (request: Request) => Promise<QuotaResult> {
  const url = process.env.DATABASE_URL;
  if (!url) {
    if (fake()) return async () => "ok";
    return async () => {
      throw new Error("Falta DATABASE_URL");
    };
  }
  quota ??= createQuota(createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined }));
  const salt = process.env.QUOTA_SALT ?? "";
  return (request) => quota!(hashIp(clientIp(request.headers), salt), today());
}
