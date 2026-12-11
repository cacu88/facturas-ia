import { today } from "@/lib/checks";
import { handleExtract } from "@/lib/extract-handler";
import { getExtractor, getQuota } from "@/lib/services";

// Tiempo máximo: la IA puede tardar con un PDF (todos sus intentos juntos, 50 s).
export const maxDuration = 60;

export function POST(request: Request) {
  return handleExtract(request, { extractor: getExtractor(), quota: getQuota(), today: () => today() });
}
