import type { RecordView } from "@finwish/shared-types";
import { formatMoney } from "@finwish/ui";
import { CategoryIcon, categoryLabel } from "./categories";
import { dayLabel, dayOf } from "./dates";

const cents = (amount: string) => Math.round(Number(amount) * 100);

/** Un movimiento. Toda la fila se toca para editarlo. Los gastos no van en rojo: anotar es lo que está bien. */
function RecordRow({ record, baseCurrency, onOpen }: { record: RecordView; baseCurrency: string; onOpen: () => void }) {
  const label = categoryLabel(record.category);
  const isIncome = record.type === "INCOME";
  const details = [
    record.description ? label : null,
    record.bucketType === "FIXED" ? "Fijo" : record.bucketType === "SAVING" ? "Ahorro" : null,
  ].filter(Boolean);
  const foreign = record.originalCurrency !== baseCurrency;

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="hover-soft flex min-h-[60px] w-full items-center gap-3 rounded-chip py-2 text-left outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-purple"
      >
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-chip border-pop border-outline ${isIncome ? "bg-semaphore-green text-on-pink" : "bg-track text-brand-purple"}`}
        >
          <CategoryIcon category={record.category} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold text-ink">{record.description || label}</span>
          {details.length > 0 ? <span className="block truncate text-xs font-semibold text-muted">{details.join(" · ")}</span> : null}
        </span>
        <span className="shrink-0 text-right">
          <span className="block font-bold tabular-nums text-ink">
            <span className="sr-only">{isIncome ? "Ingreso de " : "Gasto de "}</span>
            {isIncome ? "+" : "−"} {formatMoney(record.amount, baseCurrency)}
          </span>
          {foreign ? (
            <span className="block text-xs font-semibold text-muted">{formatMoney(record.originalAmount, record.originalCurrency)}</span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

/** Movimientos agrupados por día, con lo gastado en cada uno. */
export function RecordList({
  records,
  baseCurrency,
  onOpen,
  partial = false,
  hideDays = false,
}: {
  records: RecordView[];
  baseCurrency: string;
  onOpen: (record: RecordView) => void;
  /** Faltan páginas por cargar: el último día puede estar incompleto, así que no se muestra su total. */
  partial?: boolean;
  hideDays?: boolean;
}) {
  const days = new Map<string, RecordView[]>();
  for (const record of records) {
    const day = dayOf(new Date(record.transactionDate));
    days.set(day, [...(days.get(day) ?? []), record]);
  }
  const groups = [...days];

  return (
    <div className="flex flex-col gap-4">
      {groups.map(([day, items], index) => {
        const spent = items.reduce((total, r) => total + (r.type === "EXPENSE" ? cents(r.amount) : 0), 0);
        const complete = !partial || index < groups.length - 1;
        return (
          <section key={day}>
            {hideDays ? null : (
              <div className="flex items-baseline justify-between gap-3 border-b-2 border-track pb-1">
                <h2 className="font-display text-base font-extrabold text-ink">{dayLabel(day)}</h2>
                {spent > 0 && complete ? (
                  <p className="shrink-0 text-sm font-semibold tabular-nums text-muted">
                    <span className="sr-only">Gastaste </span>− {formatMoney((spent / 100).toFixed(2), baseCurrency)}
                  </p>
                ) : null}
              </div>
            )}
            <ul className="divide-y-2 divide-track">
              {items.map((record) => (
                <RecordRow key={record.id} record={record} baseCurrency={baseCurrency} onOpen={() => onOpen(record)} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
