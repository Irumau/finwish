import { useId, type ReactNode } from "react";
import { useModalDialog } from "../lib/useModalDialog";
import { Button } from "./Button";
import { ErrorText } from "./feedback";

/**
 * Pregunta corta antes de una acción que no se puede deshacer. Va centrada y chica, sin formulario.
 * El foco arranca en "Cancelar", así un Enter de más no borra nada.
 */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  busyLabel,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  /** Qué se va a borrar y qué consecuencia tiene. */
  children: ReactNode;
  confirmLabel: string;
  busyLabel: string;
  busy: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const dialog = useModalDialog();
  const id = useId();

  return (
    <dialog
      ref={dialog}
      role="alertdialog"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current && !busy) onClose();
      }}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      className="m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-card border-pop border-outline bg-bg p-0 text-ink shadow-pop backdrop:bg-black/60"
    >
      <div className="flex flex-col gap-4 p-5">
        <h2 id={`${id}-title`} className="font-display text-lg font-extrabold leading-tight">
          {title}
        </h2>
        <div id={`${id}-text`} className="text-sm text-muted">
          {children}
        </div>
        {error ? <ErrorText>{error}</ErrorText> : null}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="plain" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" disabled={busy} onClick={onConfirm}>
            {busy ? busyLabel : confirmLabel}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
