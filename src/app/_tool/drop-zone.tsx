"use client";

import { useState } from "react";

// Zona para arrastrar archivos o tocar y elegirlos (en el celular abre cámara/archivos).
export function DropZone({ onFiles, disabled }: { onFiles: (files: File[]) => void; disabled?: boolean }) {
  const [over, setOver] = useState(false);

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) onFiles([...e.dataTransfer.files]);
      }}
      className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
        over ? "border-emerald-500 bg-emerald-50" : "border-neutral-300 bg-white hover:border-neutral-400"
      } focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-600/20 ${disabled ? "pointer-events-none opacity-50" : ""}`}
    >
      <span className="text-3xl" aria-hidden>
        📄
      </span>
      <span className="font-medium text-neutral-900">Arrastrá tus facturas o tocá para elegirlas</span>
      <span className="text-sm text-neutral-500">PDF, JPG, PNG o WEBP · hasta 4 MB cada una · máximo 10</span>
      <input
        type="file"
        multiple
        accept="application/pdf,image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-label="Elegir facturas"
        disabled={disabled}
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = ""; // permite volver a elegir el mismo archivo
        }}
      />
    </label>
  );
}
