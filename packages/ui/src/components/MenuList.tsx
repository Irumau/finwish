import type { ReactNode } from "react";
import { ChevronRightIcon } from "./icons";

/**
 * Lista de acciones agrupadas (como los ajustes de un teléfono): una tarjeta con filas separadas por una línea.
 * Cada fila tiene ícono, nombre, una pista de una línea y una flecha. Pesa mucho menos que una pila de botones
 * iguales y deja un solo botón destacado por pantalla.
 */
export function MenuList({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col divide-y-2 divide-track overflow-hidden rounded-card border-pop border-outline bg-surface">
      {children}
    </div>
  );
}

export function MenuRow({
  icon,
  label,
  hint,
  onClick,
  disabled = false,
  tone = "default",
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  onClick: () => void;
  disabled?: boolean;
  /** `danger` pinta el ícono de rojo para las acciones que borran. */
  tone?: "default" | "danger";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="hover-soft flex min-h-[56px] w-full items-center gap-3 px-3 py-2 text-left outline-offset-0 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-purple disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span
        aria-hidden="true"
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-chip border-pop border-outline ${
          tone === "danger" ? "bg-semaphore-red text-on-pink" : "bg-track text-ink"
        }`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-ink">{label}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
      <span aria-hidden="true" className="shrink-0 text-muted">
        <ChevronRightIcon size={18} />
      </span>
    </button>
  );
}
