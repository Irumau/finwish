import { useState, type ReactNode } from "react";
import type { RecordView } from "@finwish/shared-types";
import { formatMoney, PencilIcon, TrashIcon } from "@finwish/ui";
import { CategoryIcon, categoryLabel } from "./categories";
import { dayLabel, dayOf } from "./dates";
import { RecordEditor } from "./RecordEditor";
import { RemoveRecordDialog } from "./RemoveRecordDialog";

const cents = (amount: string) => Math.round(Number(amount) * 100);

/** Un movimiento, con el lápiz y el tacho al costado. Los gastos no van en rojo: anotar es lo que está bien. */
function RecordRow({
  record,
  baseCurrency,
  onEdit,
  onRemove,
}: {
  record: RecordView;
  baseCurrency: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const label = categoryLabel(record.category);
  const name = record.description || label;
  const isIncome = record.type === "INCOME";
  const details = [
    record.originalCurrency !== baseCurrency ? formatMoney(record.originalAmount, record.originalCurrency) : null,
    record.description ? label : null,
    record.bucketType === "FIXED" ? "Fijo" : record.bucketType === "SAVING" ? "Ahorro" : null,
  ].filter(Boolean);

  return (
    <li className="flex min-h-[64px] items-center gap-3 py-2">
      <span
        aria-hidden="true"
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-chip border-pop border-outline ${isIncome ? "bg-semaphore-green text-on-pink" : "bg-track text-brand-purple"}`}
      >
        <CategoryIcon category={record.category} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink">{name}</p>
        <p className="whitespace-nowrap text-sm font-bold leading-tight tracking-tight tabular-nums text-ink min-[360px]:text-base min-[360px]:tracking-normal">
          <span className="sr-only">{isIncome ? "Ingreso de " : "Gasto de "}</span>
          {isIncome ? "+" : "−"} {formatMoney(record.amount, baseCurrency)}
        </p>
        {details.length > 0 ? <p className="truncate text-xs font-semibold text-muted">{details.join(" · ")}</p> : null}
      </div>
      <div className="-mr-2 flex shrink-0">
        <RowAction label={`Editar ${name}`} onClick={onEdit}>
          <PencilIcon />
        </RowAction>
        <RowAction label={`Borrar ${name}`} onClick={onRemove}>
          <TrashIcon />
        </RowAction>
      </div>
    </li>
  );
}

function RowAction({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="hover-soft inline-flex h-11 w-11 items-center justify-center rounded-chip text-brand-link focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-purple"
    >
      {children}
    </button>
  );
}

/** Movimientos agrupados por día, con lo gastado en cada uno. Se ocupa también de editarlos y borrarlos. */
export function RecordList({
  records,
  baseCurrency,
  partial = false,
  hideDays = false,
}: {
  records: RecordView[];
  baseCurrency: string;
  /** Faltan páginas por cargar: el último día puede estar incompleto, así que no se muestra su total. */
  partial?: boolean;
  hideDays?: boolean;
}) {
  const [editing, setEditing] = useState<RecordView | null>(null);
  const [removing, setRemoving] = useState<RecordView | null>(null);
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
                <RecordRow
                  key={record.id}
                  record={record}
                  baseCurrency={baseCurrency}
                  onEdit={() => setEditing(record)}
                  onRemove={() => setRemoving(record)}
                />
              ))}
            </ul>
          </section>
        );
      })}
      {editing ? <RecordEditor record={editing} baseCurrency={baseCurrency} onClose={() => setEditing(null)} /> : null}
      {removing ? <RemoveRecordDialog record={removing} baseCurrency={baseCurrency} onClose={() => setRemoving(null)} /> : null}
    </div>
  );
}
