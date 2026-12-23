import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./Button";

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
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    // En desarrollo React monta dos veces: showModal() sobre un <dialog> ya abierto da error.
    if (!el.open) el.showModal();
    // El <dialog> no bloquea el scroll de la página de atrás: se hace a mano.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Al desmontarse, el navegador saca solo del DOM al <dialog>; llamar a close() dispararía `onClose` otra vez.
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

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
          <Button variant="plain" onClick={onClose} className="shrink-0">
            Cerrar
          </Button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
