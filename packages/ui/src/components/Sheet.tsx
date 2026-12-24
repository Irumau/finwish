import { useId, type ReactNode } from "react";
import { useModalDialog } from "../lib/useModalDialog";
import { CloseIcon } from "./icons";

/**
 * Hoja modal reutilizable: usa <dialog> nativo, así el navegador se ocupa del foco, de Esc y del fondo.
 * En el celular sube desde abajo y ocupa casi todo el ancho; en pantallas anchas es un panel centrado.
 * Todo lo que no cabe en una tarjeta (formularios, listas, opciones) va acá, para que las tarjetas
 * conserven siempre el mismo tamaño.
 */
export function Sheet({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string | undefined;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useModalDialog();
  const titleId = useId();

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => {
        // Un toque en el fondo oscuro (fuera del panel) cierra la hoja.
        if (e.target === dialog.current) onClose();
      }}
      aria-labelledby={titleId}
      className="m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-y-auto rounded-t-band border-pop border-outline bg-bg p-0 text-ink backdrop:bg-black/60 md:m-auto md:max-w-xl md:rounded-card"
    >
      <div className="flex flex-col gap-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-xl font-extrabold leading-tight">
              {title}
            </h2>
            {subtitle ? <p className="mt-0.5 line-clamp-2 text-sm text-muted">{subtitle}</p> : null}
          </div>
          {/* Discreto a propósito: la acción de la hoja (Guardar, Sumar) es la que tiene que resaltar */}
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="hover-soft -mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-chip text-muted"
          >
            <CloseIcon strokeWidth={2.6} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
