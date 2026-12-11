import type { FileType } from "./file-check.ts";
import type { Invoice } from "./invoice.ts";

// Lo que la app necesita de una IA, sin importar cuál sea (Gemini, Claude, OpenAI...).
// Para cambiar de proveedor se escribe otro adaptador con esta misma forma.

export type InvoiceFile = { bytes: Uint8Array; type: FileType };

// Devuelve la factura ya validada, o tira uno de los errores de abajo.
export type Extractor = (file: InvoiceFile) => Promise<Invoice>;

// La IA no respondió (saturada, sin cupo, sin red): "probá en un minuto".
export class ExtractorUnavailable extends Error {}

// La IA respondió, pero no se pudo sacar una factura del archivo.
// userMessage es lo que ve la persona (sin detalles internos).
export class UnreadableDocument extends Error {
  userMessage: string;
  constructor(message: string, userMessage = "No encontré una factura legible en este archivo.") {
    super(message);
    this.userMessage = userMessage;
  }
}
