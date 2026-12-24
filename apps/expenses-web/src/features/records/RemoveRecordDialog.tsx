import type { RecordView } from "@finwish/shared-types";
import { errorMessage } from "@finwish/api-client";
import { ConfirmDialog, formatMoney } from "@finwish/ui";
import { categoryLabel } from "./categories";
import { useRemoveRecord } from "./hooks";

/** "¿Seguro que querés borrar este registro?", con el movimiento a la vista para no equivocarse de fila. */
export function RemoveRecordDialog({ record, baseCurrency, onClose }: { record: RecordView; baseCurrency: string; onClose: () => void }) {
  const remove = useRemoveRecord();
  return (
    <ConfirmDialog
      title="¿Seguro que querés borrar este registro?"
      confirmLabel="Sí, borrar"
      busyLabel="Borrando…"
      busy={remove.isPending}
      error={remove.error ? errorMessage(remove.error, "No se pudo borrar.") : null}
      onConfirm={() => remove.mutate(record.id, { onSuccess: onClose })}
      onClose={onClose}
    >
      <p className="break-words text-base font-bold text-ink">
        {record.description || categoryLabel(record.category)}, {formatMoney(record.amount, baseCurrency)}
      </p>
      <p className="mt-1">Deja de contar en tus totales y no se puede deshacer.{record.recurringId ? " Se va a seguir repitiendo: eso se corta en Lo que se repite." : ""}</p>
    </ConfirmDialog>
  );
}
