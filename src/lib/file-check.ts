// Control del archivo subido: el tipo se mira en los primeros bytes (no en la
// extensión ni en lo que dice el navegador) y hay un tamaño máximo.
// 4 MB: el límite de cuerpo de Vercel es 4,5 MB (el archivo viaja en binario).

export const MAX_BYTES = 4 * 1024 * 1024;

export type FileType = "application/pdf" | "image/png" | "image/jpeg" | "image/webp";

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

export function detectType(bytes: Uint8Array): FileType | null {
  if (startsWith(bytes, ascii("%PDF-"))) return "application/pdf";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "image/webp";
  return null;
}

export type FileCheck = { ok: true; type: FileType } | { ok: false; status: 413 | 415; error: string };

export function checkFile(bytes: Uint8Array): FileCheck {
  if (bytes.length > MAX_BYTES) return { ok: false, status: 413, error: "El archivo pesa más de 4 MB" };
  const type = bytes.length > 0 ? detectType(bytes) : null;
  if (!type) return { ok: false, status: 415, error: "Solo se aceptan PDF, JPG, PNG o WEBP" };
  return { ok: true, type };
}
