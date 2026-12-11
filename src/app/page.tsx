import { InvoiceTool } from "./_tool/invoice-tool";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:py-12">
      <h1 className="text-3xl font-bold tracking-tight text-neutral-900 sm:text-4xl">Pasá tus facturas a Excel en segundos</h1>
      <p className="mt-3 max-w-2xl text-neutral-600">
        Subí facturas en PDF o foto. La IA extrae los datos, revisa que las cuentas cierren y te marca lo que hay que mirar.
        Corregís en la tabla y descargás la planilla.
      </p>
      <p role="note" className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Demo: subí solo facturas de ejemplo, no datos reales. No se guarda nada.
      </p>
      <div className="mt-6">
        <InvoiceTool />
      </div>
    </main>
  );
}
