"use client";

import { useRef, useState } from "react";
import { checkInvoice, today, type Alert } from "@/lib/checks";
import { invoicesCsv, linesCsv, type Row } from "@/lib/csv";
import { MAX_BYTES } from "@/lib/file-check";
import type { Invoice } from "@/lib/invoice";
import { DropZone } from "./drop-zone";
import { InvoiceCard } from "./invoice-card";
import { SAMPLES } from "./samples";
import type { Item } from "./types";

const MAX_FILES = 10;
const CONCURRENCY = 2; // de a 2, para no saturar la IA gratis

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a); // Safari de iOS viejo ignora el clic si el enlace no está en la página
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function InvoiceTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  // La cola vive en refs y se maneja desde los eventos (sin efectos que corran dos veces).
  const files = useRef(new Map<string, File>());
  const running = useRef(new Map<string, AbortController>());
  const queue = useRef<string[]>([]);
  const count = useRef(0); // cuántas tarjetas hay, sin esperar al próximo render

  const update = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  async function extract(id: string) {
    const file = files.current.get(id);
    if (!file) return;
    const controller = new AbortController();
    running.current.set(id, controller);
    update(id, { status: "working" });
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch("/api/extract", { method: "POST", body: form, signal: controller.signal });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.invoice) update(id, { status: "done", invoice: body.invoice });
      else update(id, { status: "error", error: body?.error ?? "No se pudo leer el archivo." });
    } catch {
      // Si se quitó la tarjeta, el update no encuentra nada y no pasa nada.
      update(id, { status: "error", error: "Sin conexión. Probá de nuevo." });
    } finally {
      running.current.delete(id);
      files.current.delete(id);
    }
  }

  function pump() {
    while (running.current.size < CONCURRENCY && queue.current.length > 0) {
      const id = queue.current.shift()!;
      void extract(id).finally(pump);
    }
  }

  function addFiles(list: File[]) {
    const room = Math.max(MAX_FILES - count.current, 0);
    const accepted = list.slice(0, room);
    count.current += accepted.length;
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

  // Carga una factura de ejemplo como si la hubieran subido.
  async function addSample(file: string) {
    try {
      const res = await fetch(`/samples/${file}`);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      addFiles([new File([blob], file, { type: blob.type })]);
    } catch {
      setNotice("No se pudo cargar el ejemplo. Probá de nuevo.");
    }
  }

  function remove(id: string) {
    queue.current = queue.current.filter((q) => q !== id);
    running.current.get(id)?.abort(); // libera su lugar en la cola enseguida
    files.current.delete(id);
    count.current = Math.max(count.current - 1, 0);
    setItems((prev) => prev.filter((i) => i.id !== id));
    setNotice(null);
  }

  function setUnreadable(id: string, field: string, unreadable: boolean) {
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== id) return i;
        const others = (i.unreadable ?? []).filter((f) => f !== field);
        return { ...i, unreadable: unreadable ? [...others, field] : others };
      }),
    );
  }

  // Solo hay facturas después de subir algo: today() nunca corre al prerenderizar.
  const done = items.filter((i): i is Item & { invoice: Invoice } => i.status === "done" && !!i.invoice);
  const todayIso = done.length > 0 ? today() : "";
  const alertsFor = (item: Item): Alert[] =>
    item.invoice
      ? [
          ...(item.unreadable ?? []).map((field) => ({ field, message: "Hay un monto que no se entiende: corregilo (ej. 1.220,50)" })),
          ...checkInvoice(item.invoice, todayIso),
        ]
      : [];
  const rows: Row[] = done.map((i) => ({ fileName: i.fileName, invoice: i.invoice, alerts: alertsFor(i) }));
  const toReview = rows.filter((r) => r.alerts.length > 0).length;

  return (
    <section aria-label="Herramienta" className="space-y-4">
      <DropZone onFiles={addFiles} disabled={items.length >= MAX_FILES} />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-neutral-600">¿No tenés una a mano? Probá con:</span>
        {SAMPLES.map((s) => (
          <button
            key={s.file}
            type="button"
            disabled={items.length >= MAX_FILES}
            onClick={() => void addSample(s.file)}
            className="rounded-full border border-neutral-300 bg-white px-3 py-1 text-neutral-800 hover:border-emerald-600 hover:text-emerald-700 disabled:opacity-50"
          >
            {s.label}
          </button>
        ))}
      </div>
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
            className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 sm:flex-none"
          >
            Descargar planilla
          </button>
          <button
            type="button"
            onClick={() => download("detalle.csv", linesCsv(rows))}
            className="flex-1 rounded-lg border border-neutral-300 px-3 py-2 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 sm:flex-none"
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
            alerts={alertsFor(item)}
            onChange={(invoice) => update(item.id, { invoice })}
            onUnreadable={(field, unreadable) => setUnreadable(item.id, field, unreadable)}
            onRemove={() => remove(item.id)}
          />
        ))}
      </div>
    </section>
  );
}
