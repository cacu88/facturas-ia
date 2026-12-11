"use client";

import type { Alert } from "@/lib/checks";
import type { Invoice } from "@/lib/invoice";
import { NumberField, TextField } from "./fields";
import type { Item } from "./types";

const badge = {
  queued: ["En cola", "bg-neutral-100 text-neutral-600"],
  working: ["Leyendo…", "bg-sky-100 text-sky-700"],
  error: ["Error", "bg-red-100 text-red-700"],
  ok: ["OK", "bg-emerald-100 text-emerald-700"],
  review: ["Revisar", "bg-amber-100 text-amber-800"],
} as const;

const lineGrid = "grid grid-cols-3 gap-2 sm:grid-cols-[1fr_5rem_7rem_7rem]";

type Unreadable = (field: string, unreadable: boolean) => void;
type Props = { item: Item; alerts: Alert[]; onChange: (invoice: Invoice) => void; onUnreadable: Unreadable; onRemove: () => void };

export function InvoiceCard({ item, alerts, onChange, onUnreadable, onRemove }: Props) {
  const state = item.status === "done" ? (alerts.length ? "review" : "ok") : item.status;
  const [text, color] = badge[state];
  const titleId = `title-${item.id}`;

  return (
    <article aria-labelledby={titleId} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
      <header className="flex items-center gap-3">
        <h2 id={titleId} className="min-w-0 flex-1 truncate font-medium text-neutral-900">{item.fileName}</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${color}`}>{text}</span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Quitar ${item.fileName}`}
          className="rounded-md px-2 py-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
        >
          ✕
        </button>
      </header>

      {item.status === "error" && <p className="mt-3 text-sm text-red-700">{item.error}</p>}
      {item.status === "done" && item.invoice && <Editor invoice={item.invoice} alerts={alerts} onChange={onChange} onUnreadable={onUnreadable} />}
    </article>
  );
}

function Editor({ invoice, alerts, onChange, onUnreadable }: { invoice: Invoice; alerts: Alert[]; onChange: (invoice: Invoice) => void; onUnreadable: Unreadable }) {
  const bad = new Set(alerts.map((a) => a.field));
  // Props de cada monto: marca en rojo y avisa si lo escrito no se entiende.
  const amount = (field: string) => ({ invalid: bad.has(field), onUnreadable: (u: boolean) => onUnreadable(field, u) });
  // Copia, cambia y avisa: nunca se modifica el objeto original.
  const edit = (change: (draft: Invoice) => void) => {
    const draft = structuredClone(invoice);
    change(draft);
    onChange(draft);
  };

  return (
    <div className="mt-4 space-y-5">
      {alerts.length > 0 && (
        <ul aria-label="Alertas" className="space-y-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          {alerts.map((a, i) => (
            <li key={i}>⚠️ {a.message}</li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <TextField label="Tipo" value={invoice.documentType} onChange={(v) => edit((d) => (d.documentType = v))} />
        <TextField label="Número" value={invoice.number} invalid={bad.has("number")} onChange={(v) => edit((d) => (d.number = v))} />
        <TextField label="Fecha" placeholder="AAAA-MM-DD" value={invoice.date} invalid={bad.has("date")} onChange={(v) => edit((d) => (d.date = v))} />
        <TextField label="Moneda" value={invoice.currency} onChange={(v) => edit((d) => (d.currency = v))} />
        <TextField className="col-span-2" label="Emisor" value={invoice.issuer.name} invalid={bad.has("issuer.name")} onChange={(v) => edit((d) => (d.issuer.name = v))} />
        <TextField className="col-span-2" label="RUT emisor" value={invoice.issuer.taxId} invalid={bad.has("issuer.taxId")} onChange={(v) => edit((d) => (d.issuer.taxId = v))} />
        <TextField className="col-span-2" label="Receptor" value={invoice.receiver.name} onChange={(v) => edit((d) => (d.receiver.name = v))} />
        <TextField className="col-span-2" label="RUT receptor" value={invoice.receiver.taxId} invalid={bad.has("receiver.taxId")} onChange={(v) => edit((d) => (d.receiver.taxId = v))} />
      </div>

      {invoice.lines.length > 0 && (
        // Grilla en vez de tabla: en el celular cada línea es descripción arriba + 3 cifras abajo.
        <section aria-label="Detalle" className="text-sm">
          <h3 className="mb-2 text-xs font-medium text-neutral-500">Detalle</h3>
          <div aria-hidden className={`${lineGrid} mb-1 hidden text-xs text-neutral-500 sm:grid`}>
            <span>Descripción</span>
            <span className="text-right">Cant.</span>
            <span className="text-right">Precio</span>
            <span className="text-right">Importe</span>
          </div>
          <ol className="space-y-3 sm:space-y-1">
            {invoice.lines.map((line, i) => (
              <li key={i} className={lineGrid}>
                <TextField className="col-span-3 sm:col-span-1" hideLabel label={`Línea ${i + 1} descripción`} value={line.description} onChange={(v) => edit((d) => (d.lines[i].description = v))} />
                <NumberField hideLabel mobileLabel="Cant." {...amount(`lines.${i}.quantity`)} label={`Línea ${i + 1} cantidad`} value={line.quantity} onChange={(v) => edit((d) => (d.lines[i].quantity = v))} />
                <NumberField hideLabel mobileLabel="Precio" {...amount(`lines.${i}.unitPrice`)} label={`Línea ${i + 1} precio`} value={line.unitPrice} onChange={(v) => edit((d) => (d.lines[i].unitPrice = v))} />
                <NumberField hideLabel mobileLabel="Importe" {...amount(`lines.${i}.amount`)} label={`Línea ${i + 1} importe`} value={line.amount} onChange={(v) => edit((d) => (d.lines[i].amount = v))} />
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="ml-auto grid max-w-sm grid-cols-2 gap-x-3 gap-y-2">
        <NumberField className="col-span-2" {...amount("subtotal")} label="Subtotal" value={invoice.subtotal} onChange={(v) => edit((d) => (d.subtotal = v))} />
        {invoice.taxes.map((tax, i) => (
          <div key={i} className="col-span-2 grid grid-cols-2 gap-3">
            <NumberField {...amount(`taxes.${i}.rate`)} label={`Impuesto ${i + 1} (%)`} value={tax.rate} onChange={(v) => edit((d) => (d.taxes[i].rate = v))} />
            <NumberField {...amount(`taxes.${i}.amount`)} label={`Impuesto ${i + 1} monto`} value={tax.amount} onChange={(v) => edit((d) => (d.taxes[i].amount = v))} />
          </div>
        ))}
        <NumberField className="col-span-2" {...amount("total")} label="Total" value={invoice.total} onChange={(v) => edit((d) => (d.total = v))} />
      </div>
    </div>
  );
}
