import type { RecordView } from "@finwish/shared-types";
import { errorMessage } from "@finwish/api-client";
import { RemoveOption, Sheet } from "@finwish/ui";
import { useRemoveRecord } from "./hooks";
import { RecordForm } from "./RecordForm";

/** Hoja para anotar un movimiento nuevo (`record` null) o editar y borrar uno que ya está. */
export function RecordEditor({
  record,
  baseCurrency,
  initialDay,
  onClose,
}: {
  record: RecordView | null;
  baseCurrency: string;
  initialDay?: string;
  onClose: () => void;
}) {
  const remove = useRemoveRecord();
  return (
    <Sheet title={record ? "Editar movimiento" : "Registrar"} onClose={onClose}>
      <RecordForm record={record} baseCurrency={baseCurrency} initialDay={initialDay} onDone={onClose} />
      {record ? (
        <RemoveOption
          title="Borrar este movimiento"
          hint="Deja de contar en tus totales. No se puede deshacer."
          action="Borrar"
          confirmLabel="Sí, borrar"
          pending={remove.isPending}
          error={remove.error ? errorMessage(remove.error, "No se pudo borrar.") : null}
          onConfirm={() => remove.mutate(record.id, { onSuccess: onClose })}
        />
      ) : null}
    </Sheet>
  );
}
