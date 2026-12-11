"use client";

import { useRef, useState } from "react";
import { checkInvoice, today } from "@/lib/checks";
import { invoicesCsv, linesCsv, type Row } from "@/lib/csv";
import { MAX_BYTES } from "@/lib/file-check";
import type { Invoice } from "@/lib/invoice";
import { DropZone } from "./drop-zone";
import { InvoiceCard } from "./invoice-card";
import type { Item } from "./types";

const MAX_FILES = 10;
const CONCURRENCY = 2; // de a 2, para no saturar la IA gratis

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function InvoiceTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  // La cola vive en refs y se maneja desde los eventos (sin efectos que corran dos veces).
  const files = useRef(new Map<string, File>());
  const queue = useRef<string[]>([]);
  const active = useRef(0);

  const update = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  async function extract(id: string) {
    const file = files.current.get(id);
    if (!file) return;
    update(id, { status: "working" });
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/extract", { method: "POST", body: form });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.invoice) update(id, { status: "done", invoice: body.invoice });
      else update(id, { status: "error", error: body?.error ?? "No se pudo leer el archivo." });
    } catch {
      update(id, { status: "error", error: "Sin conexión. Probá de nuevo." });
    } finally {
      files.current.delete(id);
    }
  }

  function pump() {
    while (active.current < CONCURRENCY && queue.current.length > 0) {
      const id = queue.current.shift()!;
      active.current++;
      void extract(id).finally(() => {
        active.current--;
        pump();
      });
    }
  }

  function addFiles(list: File[]) {
    const room = Math.max(MAX_FILES - items.length, 0);
    const accepted = list.slice(0, room);
    setNotice(list.length > accepted.length ? `Se pueden procesar hasta ${MAX_FILES} facturas a la vez. Quitá alguna para sumar más.` : null);

    const added: Item[] = accepted.map((file) => {
      const id = crypto.randomUUID();
      if (file.size > MAX_BYTES) return { id, fileName: file.name, status: "error", error: "El archivo pesa más de 4 MB." };
      files.current.set(id, file);
      queue.current.push(id);
      return { id, fileName: file.name, status: "queued" };
    });
    setItems((prev) => [...prev, ...added]);
    pump();
  }

  function remove(id: string) {
    queue.current = queue.current.filter((q) => q !== id);
    files.current.delete(id);
    setItems((prev) => prev.filter((i) => i.id !== id));
    setNotice(null);
  }

  // Solo hay facturas después de subir algo: today() nunca corre al prerenderizar.
  const done = items.filter((i): i is Item & { invoice: Invoice } => i.status === "done" && !!i.invoice);
  const todayIso = done.length > 0 ? today() : "";
  const alertsFor = (invoice: Invoice) => checkInvoice(invoice, todayIso);
  const rows: Row[] = done.map((i) => ({ fileName: i.fileName, invoice: i.invoice, alerts: alertsFor(i.invoice) }));
  const toReview = rows.filter((r) => r.alerts.length > 0).length;

  return (
    <section aria-label="Herramienta" className="space-y-4">
      <DropZone onFiles={addFiles} disabled={items.length >= MAX_FILES} />
      {notice && (
        <p role="status" className="text-sm text-amber-800">
          {notice}
        </p>
      )}

      {rows.length > 0 && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-neutral-200 bg-white/95 p-3 shadow-sm backdrop-blur">
          <p className="w-full text-sm text-neutral-700 sm:w-auto sm:flex-1" role="status">
            {rows.length} {rows.length === 1 ? "factura" : "facturas"}
            {toReview > 0 ? ` · ${toReview} para revisar` : " · todo cierra"}
          </p>
          <button
            type="button"
            onClick={() => download("facturas.csv", invoicesCsv(rows))}
            className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 sm:flex-none text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Descargar planilla
          </button>
          <button
            type="button"
            onClick={() => download("detalle.csv", linesCsv(rows))}
            className="flex-1 rounded-lg border border-neutral-300 px-3 py-2 sm:flex-none text-sm font-semibold text-neutral-800 hover:bg-neutral-50"
          >
            Descargar detalle
          </button>
        </div>
      )}

      <div className="space-y-3">
        {items.map((item) => (
          <InvoiceCard
            key={item.id}
            item={item}
            alerts={item.invoice ? alertsFor(item.invoice) : []}
            onChange={(invoice) => update(item.id, { invoice })}
            onRemove={() => remove(item.id)}
          />
        ))}
      </div>
    </section>
  );
}
