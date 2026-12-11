import { BOT_TURNOS_URL, REPO_URL } from "./links";

export function SiteFooter() {
  return (
    <footer className="border-t border-neutral-200 pt-6 text-sm text-neutral-600">
      <p>
        Hecho por Facundo Sevrini · Automatizaciones con IA para pequeños negocios ·{" "}
        <a href={REPO_URL} className="underline underline-offset-4 hover:text-neutral-900">
          código
        </a>{" "}
        ·{" "}
        <a href={BOT_TURNOS_URL} className="underline underline-offset-4 hover:text-neutral-900">
          otro proyecto: bot de turnos
        </a>
      </p>
      <p className="mt-2 text-neutral-500">
        Los archivos se mandan a Gemini (Google) para leerlos y no se guardan acá. En la demo gratis Google puede usar lo que
        subas: probala solo con facturas de ejemplo.
      </p>
    </footer>
  );
}
