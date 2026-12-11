export function SectionHeading({ id, kicker, title }: { id: string; kicker: string; title: string }) {
  return (
    <div>
      <p className="text-sm font-medium text-emerald-700">{kicker}</p>
      <h2 id={id} className="mt-1 text-2xl font-bold tracking-tight text-neutral-900 sm:text-3xl">
        {title}
      </h2>
    </div>
  );
}
