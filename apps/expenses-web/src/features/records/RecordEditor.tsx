import type { RecordView } from "@finwish/shared-types";
import { Sheet } from "@finwish/ui";
import { RecordForm } from "./RecordForm";

/** Hoja para anotar un movimiento nuevo (`record` null) o editar uno que ya está. */
export function RecordEditor({
  record,
  baseCurrency,
  initialDay,
  initialType,
  onClose,
}: {
  record: RecordView | null;
  baseCurrency: string;
  initialDay?: string;
  initialType?: RecordView["type"];
  onClose: () => void;
}) {
  return (
    <Sheet title={record ? "Editar registro" : "Registrar"} onClose={onClose}>
      <RecordForm record={record} baseCurrency={baseCurrency} initialDay={initialDay} initialType={initialType} onDone={onClose} />
    </Sheet>
  );
}
