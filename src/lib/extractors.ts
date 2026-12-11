import { ExtractorUnavailable, type Extractor } from "./extractor.ts";
import { fakeExtractor } from "./fake-extractor.ts";

// Elige la IA según el entorno. AI_FAKE=1 → la de mentira (pruebas y desarrollo).
// Etapa 3: acá entra el adaptador de Gemini (GEMINI_API_KEY).
export function getExtractor(): Extractor {
  if (process.env.AI_FAKE === "1") return fakeExtractor;
  return async () => {
    throw new ExtractorUnavailable("No hay IA configurada");
  };
}
