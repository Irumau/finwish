import type { ReactNode } from "react";
import { Link } from "react-router-dom";

const link = "-mr-2 inline-flex min-h-touch shrink-0 items-center rounded-chip px-2 text-sm font-bold text-brand-link";

/** Un bloque de Inicio: qué es a la izquierda y a dónde lleva a la derecha. Todos iguales, para leerlos de un vistazo. */
export function Section({ title, link: target, children }: { title: string; link: { to: string; label: string }; children?: ReactNode }) {
  const external = target.to.startsWith("http");
  return (
    <section aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 font-display text-lg font-extrabold leading-tight text-ink">{title}</h2>
        {external ? (
          <a href={target.to} aria-label={`${target.label}: ${title}`} className={link}>
            {target.label}
          </a>
        ) : (
          <Link to={target.to} aria-label={`${target.label}: ${title}`} className={link}>
            {target.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

export const sectionCard = "rounded-card border-pop border-outline bg-surface p-4 shadow-pop";
