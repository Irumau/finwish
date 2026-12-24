import { useState, type FormEvent } from "react";
import { createBudgetSchema, parseAmount, type BudgetView, type FinanceSummary, type UpdateBudgetInput } from "@finwish/shared-types";
import { errorMessage } from "@finwish/api-client";
import { Checkbox, ErrorText, Field, FormActions, formatMoney, TextInput } from "@finwish/ui";
import { CategoryPicker } from "../records/CategoryPicker";
import { categoryLabel } from "../records/categories";
import { useSaveCap } from "./hooks";

/** Crea un tope (`cap` null) o cambia su monto. Rige desde este mes. */
export function CapForm({
  cap,
  month,
  currency,
  onDone,
}: {
  cap: BudgetView | null;
  month: FinanceSummary | undefined;
  currency: string;
  onDone: () => void;
}) {
  const [category, setCategory] = useState(cap?.category ?? "");
  const [limit, setLimit] = useState(cap ? cap.limitAmount.replace(/\.00$/, "").replace(".", ",") : "");
  const [rollover, setRollover] = useState(cap?.rolloverUnused ?? false);
  const [errors, setErrors] = useState<{ limit?: string | undefined; category?: string | undefined }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const save = useSaveCap();
  const name = category.trim().toLowerCase();
  const spent = month?.byCategory.find((row) => row.category === name)?.total;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const check = createBudgetSchema.safeParse({ category, limitAmount: parseAmount(limit), rolloverUnused: rollover });
    if (!check.success) {
      const fields = check.error.issues.map((issue) => issue.path[0]);
      setErrors({
        limit: fields.includes("limitAmount") ? "Ingresá un monto mayor a 0, con hasta dos decimales." : undefined,
        category: fields.includes("category") ? "Elegí una categoría." : undefined,
      });
      return;
    }
    const handlers = { onSuccess: onDone, onError: (e: Error) => setFormError(errorMessage(e, "No se pudo guardar.")) };
    const { limitAmount, rolloverUnused } = check.data;
    if (!cap) return save.mutate({ id: null, input: { category: check.data.category, limitAmount, rolloverUnused } }, handlers);

    const changes: UpdateBudgetInput = {};
    if (limitAmount !== Number(cap.limitAmount)) changes.limitAmount = limitAmount;
    if (rolloverUnused !== cap.rolloverUnused) changes.rolloverUnused = rolloverUnused;
    if (Object.keys(changes).length === 0) return onDone();
    save.mutate({ id: cap.id, input: changes }, handlers);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {cap ? null : (
        <div className="flex flex-col gap-1.5">
          <CategoryPicker
            type="EXPENSE"
            value={category}
            onChange={(next) => {
              setCategory(next);
              setErrors((e) => ({ ...e, category: undefined }));
            }}
            invalid={errors.category !== undefined}
          />
          {errors.category ? <ErrorText id="record-category-error">{errors.category}</ErrorText> : null}
        </div>
      )}
      <Field label={`Tope por mes (${currency})`} htmlFor="cap-limit" error={errors.limit}>
        <TextInput
          id="cap-limit"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={limit}
          onChange={(e) => {
            setLimit(e.target.value);
            setErrors((current) => ({ ...current, limit: undefined }));
          }}
          aria-invalid={errors.limit ? true : undefined}
          aria-describedby={errors.limit ? "cap-limit-error" : undefined}
          className="h-16 font-display text-[28px] font-extrabold"
        />
      </Field>
      {spent ? (
        <p className="-mt-2 text-sm text-muted">
          Este mes llevás {formatMoney(spent, currency)} en {categoryLabel(name)}.
        </p>
      ) : null}
      <Checkbox checked={rollover} onChange={(e) => setRollover(e.target.checked)}>
        Pasar lo que sobre al mes siguiente
      </Checkbox>
      {formError ? <ErrorText>{formError}</ErrorText> : null}
      <FormActions submit="Guardar" busy={save.isPending} onCancel={onDone} />
    </form>
  );
}
