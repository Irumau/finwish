import { useState, type FormEvent } from "react";
import {
  createRecordSchema,
  parseAmount,
  SUPPORTED_CURRENCIES,
  updateRecordSchema,
  type RecordView,
  type SupportedCurrency,
  type UpdateRecordInput,
} from "@finwish/shared-types";
import { errorMessage } from "@finwish/api-client";
import { Checkbox, ChevronRightIcon, ErrorText, Field, FormActions, formatShortDate, SegmentedChoice, Select, TextInput } from "@finwish/ui";
import { USUALLY_FIXED } from "./categories";
import { CategoryPicker } from "./CategoryPicker";
import { dayOf, momentFor, today } from "./dates";
import { useSaveRecord } from "./hooks";

const TYPES = [
  { value: "EXPENSE", label: "Gasto" },
  { value: "INCOME", label: "Ingreso" },
] as const;

/** "4200.00" → "4200" · "4200.50" → "4200,50": como lo escribiría la persona. */
const editable = (amount: string) => amount.replace(/\.00$/, "").replace(".", ",");

/**
 * Anotar o editar un movimiento. Lo habitual son tres toques: Registrar, la categoría y Guardar (el monto ya tiene el
 * foco). Fecha, nota y si es fijo quedan plegados, con valores que casi siempre están bien.
 */
export function RecordForm({
  record,
  baseCurrency,
  initialDay = today(),
  initialType = "EXPENSE",
  onDone,
}: {
  record: RecordView | null;
  baseCurrency: string;
  /** Fecha propuesta para un movimiento nuevo. Si no es hoy, los detalles se abren para que se vea. */
  initialDay?: string | undefined;
  initialType?: RecordView["type"] | undefined;
  onDone: () => void;
}) {
  const [type, setType] = useState<RecordView["type"]>(record?.type ?? initialType);
  const [amount, setAmount] = useState(record ? editable(record.originalAmount) : "");
  const [category, setCategory] = useState(record?.category ?? "");
  const [day, setDay] = useState(record ? dayOf(new Date(record.transactionDate)) : initialDay);
  const [note, setNote] = useState(record?.description ?? "");
  const [currency, setCurrency] = useState(record?.originalCurrency ?? baseCurrency);
  /** null = lo que corresponda a la categoría, hasta que la persona lo decida. */
  const [fixedChoice, setFixedChoice] = useState<boolean | null>(record ? record.bucketType === "FIXED" : null);
  const [open, setOpen] = useState(!record && initialDay !== today());
  const [errors, setErrors] = useState<{ amount?: string | undefined; category?: string | undefined }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const save = useSaveRecord();

  const isExpense = type === "EXPENSE";
  const fixed = isExpense && (fixedChoice ?? USUALLY_FIXED.has(category));
  // Los ahorros (aportes a metas) conservan su tipo: acá solo se decide entre fijo y variable
  const isSaving = record?.bucketType === "SAVING";

  // Editar otra cosa (la nota, la fecha) conserva la tasa con la que se anotó
  const converts =
    currency !== baseCurrency &&
    (!record || currency !== record.originalCurrency || parseAmount(amount) !== Number(record.originalAmount));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const input = {
      type,
      amount: parseAmount(amount),
      category: category.trim().toLowerCase(),
      bucketType: isSaving ? ("SAVING" as const) : fixed ? ("FIXED" as const) : ("VARIABLE" as const),
      description: note.trim(),
      transactionDate: momentFor(day),
      currency: currency as SupportedCurrency,
    };
    const check = createRecordSchema.safeParse(input);
    if (!check.success) {
      const fields = check.error.issues.map((issue) => issue.path[0]);
      setErrors({
        ...(fields.includes("amount") ? { amount: "Ingresá un monto mayor a 0, con hasta dos decimales." } : {}),
        ...(fields.includes("category") ? { category: "Elegí una categoría." } : {}),
      });
      if (!fields.includes("amount") && !fields.includes("category")) setFormError("Revisá la fecha y la nota.");
      return;
    }
    setErrors({});

    const handlers = {
      onSuccess: () => {
        navigator.vibrate?.(12);
        onDone();
      },
      onError: (e: unknown) => setFormError(errorMessage(e, "No se pudo guardar.")),
    };
    if (!record) return save.mutate({ id: null, input: check.data }, handlers);

    // Solo lo que cambió: si se manda el monto, el servidor lo vuelve a convertir con la tasa de hoy
    const changes: UpdateRecordInput = {};
    if (input.type !== record.type) changes.type = input.type;
    if (input.category !== record.category) changes.category = input.category;
    if (input.bucketType !== record.bucketType) changes.bucketType = input.bucketType;
    if (input.description !== (record.description ?? "")) changes.description = input.description;
    if (day !== dayOf(new Date(record.transactionDate))) changes.transactionDate = input.transactionDate;
    if (input.amount !== Number(record.originalAmount)) changes.amount = input.amount;
    if (input.currency !== record.originalCurrency) changes.currency = input.currency;
    const patch = updateRecordSchema.safeParse(changes);
    if (!patch.success) return onDone(); // no cambió nada
    save.mutate({ id: record.id, input: patch.data }, handlers);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <SegmentedChoice
        hideLegend
        legend="Tipo de movimiento"
        name="record-type"
        value={type}
        options={TYPES}
        onChange={(next) => {
          setType(next);
          setCategory("");
        }}
      />

      <div className="flex flex-col gap-1.5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
          <Field label="Monto" htmlFor="record-amount">
            <TextInput
              id="record-amount"
              // <dialog> le da el foco al abrirse a lo que lleve este atributo; `autoFocus` de React no lo escribe
              // Al editar no: en el celular el teclado taparía la hoja
              ref={record ? undefined : (el) => el?.setAttribute("autofocus", "")}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setErrors((current) => ({ ...current, amount: undefined }));
              }}
              aria-invalid={errors.amount ? true : undefined}
              aria-describedby={errors.amount ? "record-amount-error" : undefined}
              // Un monto largo ("1.200.000,50") se achica para entrar al lado de la moneda en pantallas de 320 px
              className={`h-16 font-display font-extrabold ${amount.length > 9 ? "text-[20px] min-[360px]:text-[24px]" : "text-[28px]"}`}
            />
          </Field>
          <Field label="Moneda" htmlFor="record-currency">
            <Select
              id="record-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="h-16 font-bold"
            >
              {SUPPORTED_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {errors.amount ? <ErrorText id="record-amount-error">{errors.amount}</ErrorText> : null}
        {converts ? (
          <p className="text-sm text-muted">Lo pasamos a {baseCurrency} con la tasa de hoy y guardamos los dos montos.</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <CategoryPicker
          key={type}
          type={type}
          value={category}
          onChange={(next) => {
            setCategory(next);
            setErrors((e) => ({ ...e, category: undefined }));
          }}
          invalid={errors.category !== undefined}
        />
        {errors.category ? <ErrorText id="record-category-error">{errors.category}</ErrorText> : null}
      </div>

      <div className="rounded-button border-pop border-outline bg-surface">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-touch w-full items-center gap-2 px-3 text-left"
        >
          <span className="min-w-0 flex-1 truncate text-sm">
            <span className="font-bold text-ink">Detalles</span>
            <span className="text-muted">
              {fixed ? " · Gasto fijo" : ""}
              {" · "}
              {day === today() ? "Hoy" : formatShortDate(day)}
            </span>
          </span>
          <span aria-hidden="true" className={`shrink-0 text-muted transition-transform ${open ? "rotate-90" : ""}`}>
            <ChevronRightIcon size={18} />
          </span>
        </button>
        {open ? (
          <div className="flex flex-col gap-4 border-t-2 border-track p-3">
            <Field label="Nota (opcional)" htmlFor="record-note">
              <TextInput
                id="record-note"
                maxLength={500}
                placeholder={isExpense ? "Café con amigas" : "Aguinaldo"}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </Field>
            <Field label="Fecha" htmlFor="record-day">
              <TextInput id="record-day" type="date" max={today()} value={day} onChange={(e) => setDay(e.target.value || today())} />
            </Field>
            {isExpense && !isSaving ? (
              <Checkbox checked={fixed} onChange={(e) => setFixedChoice(e.target.checked)}>
                Es un gasto fijo, de los que se repiten todos los meses
              </Checkbox>
            ) : null}
          </div>
        ) : null}
      </div>

      {formError ? <ErrorText>{formError}</ErrorText> : null}
      <FormActions submit="Guardar" busy={save.isPending} onCancel={onDone} />
    </form>
  );
}
