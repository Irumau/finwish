import { FREQUENCIES, type Frequency } from "@finwish/shared-types";
import { Field, Select } from "@finwish/ui";

const LABELS: Record<Frequency, string> = {
  DAILY: "Todos los días",
  WEEKLY: "Todas las semanas",
  MONTHLY: "Todos los meses",
};
/** Corto, para las filas de la lista. */
export const frequencyShort: Record<Frequency, string> = { DAILY: "Cada día", WEEKLY: "Cada semana", MONTHLY: "Cada mes" };
export const frequencyLabel = (frequency: Frequency) => LABELS[frequency];

export function FrequencySelect<T extends Frequency | "">({
  id,
  value,
  onChange,
  allowNone = false,
}: {
  id: string;
  value: T;
  onChange: (value: T) => void;
  allowNone?: boolean;
}) {
  return (
    <Field label="Se repite" htmlFor={id}>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {allowNone ? <option value="">No se repite</option> : null}
        {[...FREQUENCIES].reverse().map((frequency) => (
          <option key={frequency} value={frequency}>
            {LABELS[frequency]}
          </option>
        ))}
      </Select>
    </Field>
  );
}
