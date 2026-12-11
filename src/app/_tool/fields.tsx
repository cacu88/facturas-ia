"use client";

import { useState } from "react";
import { num } from "@/lib/csv";
import { parseAmount } from "@/lib/numbers";

const inputClass =
  "w-full rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-sm text-neutral-900 outline-none " +
  "focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 " +
  "aria-invalid:border-red-500 aria-invalid:bg-red-50 aria-invalid:focus:ring-red-500/20";

// hideLabel: el rótulo completo solo lo leen los lectores de pantalla.
// mobileLabel: texto corto visible solo en celular (en escritorio lo da el encabezado de la grilla).
type Base = { label: string; invalid?: boolean; hideLabel?: boolean; mobileLabel?: string; className?: string };

const labelText = "mb-1 block text-xs font-medium text-neutral-500";

function Label({ label, hideLabel, mobileLabel }: Pick<Base, "label" | "hideLabel" | "mobileLabel">) {
  if (!hideLabel) return <span className={labelText}>{label}</span>;
  return (
    <>
      <span className="sr-only">{label}</span>
      {mobileLabel && (
        <span aria-hidden className={`${labelText} sm:hidden`}>
          {mobileLabel}
        </span>
      )}
    </>
  );
}

export function TextField({ label, value, onChange, invalid, hideLabel, className, placeholder }: Base & {
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
}) {
  return (
    <label className={className}>
      <Label label={label} hideLabel={hideLabel} />
      <input
        className={inputClass}
        value={value ?? ""}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        onChange={(e) => onChange(e.target.value.trim() === "" ? null : e.target.value)}
      />
    </label>
  );
}

// Muestra lo que se escribe tal cual; actualiza la factura solo cuando es un número válido.
// onUnreadable avisa si lo escrito no es un monto: la factura conserva el valor
// anterior, así que la tarjeta tiene que pasar a "Revisar" hasta que se corrija.
export function NumberField({ label, value, onChange, onUnreadable, invalid, hideLabel, mobileLabel, className }: Base & {
  value: number | null;
  onChange: (value: number | null) => void;
  onUnreadable?: (unreadable: boolean) => void;
}) {
  const [text, setText] = useState(num(value));
  const unreadable = parseAmount(text) === undefined;
  return (
    <label className={className}>
      <Label label={label} hideLabel={hideLabel} mobileLabel={mobileLabel} />
      <input
        className={`${inputClass} text-right tabular-nums`}
        inputMode="decimal"
        value={text}
        aria-invalid={invalid || unreadable || undefined}
        onChange={(e) => {
          setText(e.target.value);
          const parsed = parseAmount(e.target.value);
          onUnreadable?.(parsed === undefined);
          if (parsed !== undefined) onChange(parsed);
        }}
      />
    </label>
  );
}
