import type { Invoice } from "@/lib/invoice";

// Un archivo subido y en qué anda.
export type Item = {
  id: string;
  fileName: string;
  status: "queued" | "working" | "done" | "error";
  error?: string;
  invoice?: Invoice;
};
