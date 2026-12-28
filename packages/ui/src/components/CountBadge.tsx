/** Numerito sobre un ícono: cuántas novedades hay. Decorativo: el texto para lectores de pantalla va en quien lo contiene. */
export function CountBadge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full border-pop border-outline bg-semaphore-green px-1 text-[11px] font-extrabold leading-none text-on-pink ${className}`}
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}
