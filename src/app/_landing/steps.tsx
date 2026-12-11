import { SectionHeading } from "./section-heading";

const STEPS = [
  { title: "Subís las facturas", text: "PDF o foto sacada con el celular, hasta 10 a la vez. Aunque la foto esté torcida." },
  { title: "La IA las lee y revisa", text: "Saca emisor, RUT, fecha, número, líneas, IVA y total, y controla que las cuentas cierren." },
  { title: "Corregís y descargás", text: "Lo dudoso queda marcado. Lo arreglás en la tabla y bajás la planilla lista para Excel." },
];

export function Steps() {
  return (
    <section aria-labelledby="steps-title">
      <SectionHeading id="steps-title" kicker="Cómo funciona" title="De la pila de papeles a la planilla" />
      <ol className="mt-6 grid gap-4 sm:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="rounded-xl border border-neutral-200 bg-white p-5">
            <span className="grid size-8 place-items-center rounded-full bg-emerald-50 text-sm font-semibold text-emerald-700">{i + 1}</span>
            <h3 className="mt-3 font-semibold text-neutral-900">{s.title}</h3>
            <p className="mt-1 text-sm text-neutral-600">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
