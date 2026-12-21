import { useState } from "react";
import { Button } from "./ui";

/**
 * Una acción que borra algo, explicada y con confirmación en dos pasos ("Quitar…" → "Sí, quitar" / "Cancelar").
 * Se usa en la hoja "Quitar", donde viven todas las acciones destructivas, lejos de las de uso diario.
 */
export function RemoveOption({
  title,
  hint,
  action,
  confirmLabel,
  onConfirm,
  pending,
  error,
}: {
  title: string;
  hint: string;
  action: string;
  confirmLabel: string;
  onConfirm: () => void;
  pending: boolean;
  error?: string | null;
}) {
  const [confirming, setConfirming] = useState(false);

  return (
    <section className="flex flex-col gap-3 rounded-card border-pop border-outline bg-surface p-4">
      <div>
        <h3 className="font-bold text-ink">{title}</h3>
        <p className="text-sm text-muted">{hint}</p>
      </div>
      {confirming ? (
        <div className="flex flex-col gap-2">
          <Button variant="danger" className="w-full" disabled={pending} onClick={onConfirm}>
            {pending ? "Quitando…" : confirmLabel}
          </Button>
          <Button variant="plain" className="w-full" disabled={pending} onClick={() => setConfirming(false)}>
            Cancelar
          </Button>
        </div>
      ) : (
        <Button variant="plain" className="w-full" onClick={() => setConfirming(true)}>
          {action}
        </Button>
      )}
      {error ? (
        <p role="alert" className="text-sm font-semibold text-ink">
          {error}
        </p>
      ) : null}
    </section>
  );
}
