import { SUPPORTED_CURRENCIES } from "@finwish/shared-types";
import { ErrorText, Field, Select, TextInput } from "@finwish/ui";

/** El monto en grande con su moneda al lado, siempre a la vista. */
export function AmountField({
  amount,
  currency,
  onAmount,
  onCurrency,
  error,
  note,
  focusOnOpen,
}: {
  amount: string;
  currency: string;
  onAmount: (amount: string) => void;
  onCurrency: (currency: string) => void;
  error?: string | undefined;
  /** Qué pasa con la conversión, si la moneda no es la de la persona. */
  note: string | null;
  focusOnOpen: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <Field label="Monto" htmlFor="record-amount">
          <TextInput
            id="record-amount"
            // <dialog> le da el foco al abrirse a lo que lleve este atributo; `autoFocus` de React no lo escribe
            ref={focusOnOpen ? (el) => el?.setAttribute("autofocus", "") : undefined}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            value={amount}
            onChange={(e) => onAmount(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "record-amount-error" : undefined}
            // Un monto largo ("1.200.000,50") se achica para entrar al lado de la moneda en pantallas de 320 px
            className={`h-16 font-display font-extrabold ${amount.length > 9 ? "text-[20px] min-[360px]:text-[24px]" : "text-[28px]"}`}
          />
        </Field>
        <Field label="Moneda" htmlFor="record-currency">
          <Select id="record-currency" value={currency} onChange={(e) => onCurrency(e.target.value)} className="h-16 font-bold">
            {SUPPORTED_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {error ? <ErrorText id="record-amount-error">{error}</ErrorText> : null}
      {note ? <p className="text-sm text-muted">{note}</p> : null}
    </div>
  );
}
