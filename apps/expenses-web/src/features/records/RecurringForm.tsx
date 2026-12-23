import { useState, type FormEvent } from "react";
import { parseAmount, updateRecurringSchema, type RecurringView, type SupportedCurrency, type UpdateRecurringInput } from "@finwish/shared-types";
import { errorMessage } from "@finwish/api-client";
import { Checkbox, ErrorText, Field, FormActions, TextInput } from "@finwish/ui";
import { AmountField } from "./AmountField";
import { CategoryPicker } from "./CategoryPicker";
import { tomorrow } from "./dates";
import { FrequencySelect } from "./frequency";
import { useUpdateRecurring } from "./hooks";

const editable = (amount: string) => amount.replace(/\.00$/, "").replace(".", ",");

/** Cambia lo que se va a anotar de ahora en más. */
export function RecurringForm({ item, baseCurrency, onDone }: { item: RecurringView; baseCurrency: string; onDone: () => void }) {
  const [amount, setAmount] = useState(editable(item.amount));
  const [currency, setCurrency] = useState(item.currency);
  const [category, setCategory] = useState(item.category);
  const [note, setNote] = useState(item.description ?? "");
  const [frequency, setFrequency] = useState(item.frequency);
  const [nextDate, setNextDate] = useState(item.nextDate);
  const [fixed, setFixed] = useState(item.bucketType === "FIXED");
  const [errors, setErrors] = useState<{ amount?: string | undefined; category?: string | undefined; date?: string | undefined }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const update = useUpdateRecurring();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const changes: UpdateRecurringInput = {};
    const value = parseAmount(amount);
    const trimmed = category.trim().toLowerCase();
    if (value !== Number(item.amount)) changes.amount = value;
    if (currency !== item.currency) changes.currency = currency as SupportedCurrency;
    if (trimmed !== item.category) changes.category = trimmed;
    if (note.trim() !== (item.description ?? "")) changes.description = note.trim();
    if (frequency !== item.frequency) changes.frequency = frequency;
    if (nextDate !== item.nextDate) changes.nextDate = nextDate;
    if (fixed !== (item.bucketType === "FIXED")) changes.bucketType = fixed ? "FIXED" : "VARIABLE";
    if (Object.keys(changes).length === 0) return onDone();

    const check = updateRecurringSchema.safeParse(changes);
    const badDate = changes.nextDate !== undefined && changes.nextDate < tomorrow();
    if (!check.success || badDate) {
      const fields = check.success ? [] : check.error.issues.map((issue) => issue.path[0]);
      setErrors({
        amount: fields.includes("amount") ? "Ingresá un monto mayor a 0, con hasta dos decimales." : undefined,
        category: fields.includes("category") ? "Elegí una categoría." : undefined,
        date: badDate || fields.includes("nextDate") ? "Elegí una fecha desde mañana." : undefined,
      });
      return;
    }
    update.mutate({ id: item.id, input: check.data }, { onSuccess: onDone, onError: (e) => setFormError(errorMessage(e, "No se pudo guardar.")) });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <AmountField
        amount={amount}
        currency={currency}
        onAmount={(next) => {
          setAmount(next);
          setErrors((e) => ({ ...e, amount: undefined }));
        }}
        onCurrency={setCurrency}
        error={errors.amount}
        focusOnOpen={false}
        note={currency !== baseCurrency ? `Se pasa a ${baseCurrency} con la tasa del día en que se anota.` : null}
      />
      <div className="flex flex-col gap-1.5">
        <CategoryPicker
          type={item.type}
          value={category}
          onChange={(next) => {
            setCategory(next);
            setErrors((e) => ({ ...e, category: undefined }));
          }}
          invalid={errors.category !== undefined}
        />
        {errors.category ? <ErrorText id="record-category-error">{errors.category}</ErrorText> : null}
      </div>
      <FrequencySelect id="recurring-frequency" value={frequency} onChange={setFrequency} />
      <Field label="Próxima fecha" htmlFor="recurring-next" error={errors.date}>
        <TextInput
          id="recurring-next"
          type="date"
          min={tomorrow()}
          value={nextDate}
          onChange={(e) => {
            setNextDate(e.target.value);
            setErrors((current) => ({ ...current, date: undefined }));
          }}
          aria-invalid={errors.date ? true : undefined}
          aria-describedby={errors.date ? "recurring-next-error" : undefined}
        />
      </Field>
      <Field label="Nota (opcional)" htmlFor="recurring-note">
        <TextInput id="recurring-note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {item.type === "EXPENSE" ? (
        <Checkbox checked={fixed} onChange={(e) => setFixed(e.target.checked)}>
          Es un gasto fijo, como el alquiler o la luz
        </Checkbox>
      ) : null}
      {formError ? <ErrorText>{formError}</ErrorText> : null}
      <FormActions submit="Guardar" busy={update.isPending} onCancel={onDone} />
    </form>
  );
}
