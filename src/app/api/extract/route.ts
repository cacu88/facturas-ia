import { today } from "@/lib/checks";
import { handleExtract } from "@/lib/extract-handler";
import { getExtractor } from "@/lib/extractors";

// Tiempo máximo: la IA puede tardar con un PDF (su propio límite es 45 s).
export const maxDuration = 60;

export function POST(request: Request) {
  return handleExtract(request, { extractor: getExtractor(), today: () => today() });
}
