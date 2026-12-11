import { SectionHeading } from "./section-heading";

// Lo mismo que controla src/lib/checks.ts, dicho para el cliente.
const CHECKS = [
  "Que las líneas sumen el subtotal",
  "Que subtotal + IVA dé el total",
  "Que cada línea cierre: cantidad × precio = importe",
  "Que el RUT (o CUIT) sea válido",
  "Que la fecha exista y no sea futura",
  "Que no falten número, emisor, fecha ni total",
];

export function Checks() {
  return (
    <section aria-labelledby="checks-title" className="grid gap-6 rounded-2xl border border-neutral-200 bg-white p-6 sm:p-8 lg:grid-cols-[1fr_1.2fr]">
      <div>
        <SectionHeading id="checks-title" kicker="No confíes a ciegas" title="Revisa las cuentas por vos" />
        <p className="mt-3 text-neutral-600">
          La IA puede leer mal un número. Por eso cada factura pasa por controles hechos con código, no con IA, y lo que no
          cierra queda en rojo antes de que llegue a tu planilla.
        </p>
      </div>
      <ul className="grid content-start gap-2 sm:grid-cols-2">
        {CHECKS.map((c) => (
          <li key={c} className="flex gap-2 rounded-lg bg-neutral-50 px-3 py-2 text-sm text-neutral-800">
            <span aria-hidden className="text-emerald-600">✓</span>
            {c}
          </li>
        ))}
      </ul>
    </section>
  );
}
