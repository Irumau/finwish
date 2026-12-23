import type { Frequency, RecordView } from "@finwish/shared-types";
import { Sheet } from "@finwish/ui";
import { RecordForm } from "./RecordForm";

/** Hoja para anotar un movimiento nuevo (`record` null) o editar uno que ya está. */
export function RecordEditor({
  record,
  baseCurrency,
  initialDay,
  initialType,
  initialRepeat,
  onClose,
}: {
  record: RecordView | null;
  baseCurrency: string;
  initialDay?: string;
  initialType?: RecordView["type"];
  initialRepeat?: Frequency;
  onClose: () => void;
}) {
  return (
    <Sheet title={record ? "Editar registro" : "Registrar"} onClose={onClose}>
      <RecordForm record={record} baseCurrency={baseCurrency} initialDay={initialDay} initialType={initialType} initialRepeat={initialRepeat} onDone={onClose} />
    </Sheet>
  );
}
