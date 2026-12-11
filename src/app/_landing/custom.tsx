import { SectionHeading } from "./section-heading";

const IDEAS = [
  { title: "Directo a tu planilla", text: "Las filas se agregan solas a tu Google Sheets o Excel, sin descargar nada." },
  { title: "Desde tu correo", text: "Las facturas que llegan por mail se procesan solas y quedan cargadas." },
  { title: "Tus columnas", text: "Centro de costo, categoría de gasto o el formato que pida tu contador o tu sistema." },
];

export function Custom() {
  return (
    <section aria-labelledby="custom-title">
      <SectionHeading id="custom-title" kicker="Para tu negocio o estudio contable" title="Esta es una demo. La versión a medida va más lejos" />
      <ul className="mt-6 grid gap-4 sm:grid-cols-3">
        {IDEAS.map((i) => (
          <li key={i.title} className="rounded-xl border border-dashed border-neutral-300 p-5">
            <h3 className="font-semibold text-neutral-900">{i.title}</h3>
            <p className="mt-1 text-sm text-neutral-600">{i.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
