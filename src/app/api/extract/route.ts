import { today } from "@/lib/checks";
import { handleExtract } from "@/lib/extract-handler";
import { getExtractor, getQuota } from "@/lib/services";

// Tiempo máximo: la IA puede tardar con un PDF (todos sus intentos juntos, 50 s).
export const maxDuration = 60;

export function POST(request: Request) {
  const extractor = getExtractor();
  const quota = getQuota();
  // Configuración incompleta: se corta acá, sin descontar cupo (el detalle queda en los logs).
  if (!extractor || !quota) return Response.json({ error: "El servicio no está disponible." }, { status: 500 });
  return handleExtract(request, { extractor, quota, today: () => today() });
}
