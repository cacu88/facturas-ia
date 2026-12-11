import { REPO_URL } from "./links";

export function SiteHeader() {
  return (
    <header className="border-b border-neutral-200 bg-white/80">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-4 px-4 py-3">
        <span className="flex items-center gap-2 font-semibold text-neutral-900">
          <span aria-hidden className="grid size-7 place-items-center rounded-md bg-emerald-600 text-sm text-white">
            $
          </span>
          Facturas con IA
        </span>
        <a href={REPO_URL} className="text-sm text-neutral-600 underline-offset-4 hover:text-neutral-900 hover:underline">
          Código en GitHub
        </a>
      </div>
    </header>
  );
}
