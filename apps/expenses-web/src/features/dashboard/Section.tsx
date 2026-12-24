import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRightIcon, linkButtonClass } from "@finwish/ui";

type Target = { to: string; label: string };

/** Lleva a otra pantalla: de esta app, o de la otra si la dirección es completa. */
function Go({ to, className, label, children }: { to: string; className: string; label: string; children: ReactNode }) {
  const props = { className, "aria-label": label, children };
  return to.startsWith("http") ? <a href={to} {...props} /> : <Link to={to} {...props} />;
}

/** Un bloque de Inicio: qué es a la izquierda y a dónde lleva a la derecha. Todos iguales, para leerlos de un vistazo. */
export function Section({ title, link, children }: { title: string; link: Target; children?: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <h2 className="min-w-0 font-display text-lg font-extrabold leading-tight text-ink">{title}</h2>
        {/* La zona que se toca mide 44 px; el botón que se ve, 36, para no competir con las acciones grandes */}
        <Go to={link.to} label={`${link.label}: ${title}`} className="group inline-flex min-h-touch shrink-0 items-center rounded-chip">
          <span className="inline-flex h-9 items-center gap-1 rounded-chip border-pop border-outline bg-surface pl-3 pr-2 text-sm font-bold text-ink transition-colors group-hover:bg-track">
            {link.label}
            <ChevronRightIcon size={16} strokeWidth={3} />
          </span>
        </Go>
      </div>
      {children}
    </section>
  );
}

/** El mismo bloque cuando todavía no hay nada: el siguiente paso es un botón entero, no un enlace al costado. */
export function EmptySection({ title, action, children }: { title: string; action: Target; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-card border-pop border-dashed border-outline bg-surface p-4">
      <h2 className="font-display text-lg font-extrabold leading-tight text-ink">{title}</h2>
      <p className="mt-1 text-sm text-muted">{children}</p>
      <Go to={action.to} label={action.label} className={`${linkButtonClass} mt-3 w-full`}>
        {action.label}
        <ChevronRightIcon size={18} strokeWidth={3} />
      </Go>
    </section>
  );
}

export const sectionCard = "rounded-card border-pop border-outline bg-surface p-4 shadow-pop";
