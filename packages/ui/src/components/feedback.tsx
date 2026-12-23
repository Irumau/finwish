import type { ReactNode } from "react";
import { Button } from "./Button";

/** Mensaje de error (rojo) o de aviso (verde) con el mismo aspecto en todas las pantallas. */
export function Notice({ tone, children }: { tone: "error" | "ok"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-chip border-pop border-outline px-3 py-2 font-semibold text-on-pink ${
        tone === "error" ? "bg-semaphore-red" : "bg-semaphore-green"
      }`}
    >
      {children}
    </p>
  );
}

/** Error en texto simple, debajo de un campo o al pie de un formulario. */
export function ErrorText({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <p id={id} role="alert" className={`text-sm font-semibold text-ink ${className}`}>
      {children}
    </p>
  );
}

/** No se pudo cargar algo: qué falló y un botón para reintentar. */
export function LoadError({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2">
      <p className="text-sm font-semibold">{children}</p>
      <Button variant="plain" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  );
}

/** Tarjeta punteada para listas vacías: dice qué pasó y qué hacer, sin disculparse. */
export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-card border-pop border-dashed border-outline bg-surface p-8 text-center">
      <p className="font-display text-xl font-extrabold text-ink">{title}</p>
      {children ? <div className="mt-1 text-muted">{children}</div> : null}
    </div>
  );
}
