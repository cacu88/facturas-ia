import type { Invoice } from "@/lib/invoice";

// Un archivo subido y en qué anda.
export type Item = {
  id: string;
  fileName: string;
  status: "queued" | "working" | "done" | "error";
  error?: string;
  invoice?: Invoice;
  // Campos donde se escribió algo que no es un monto (ej. "lines.0.amount").
  unreadable?: string[];
};
