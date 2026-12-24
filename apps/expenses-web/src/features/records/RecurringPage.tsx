import { useState } from "react";
import { Link } from "react-router-dom";
import type { RecurringView } from "@finwish/shared-types";
import { AppShell, useAuth } from "@finwish/account";
import { errorMessage } from "@finwish/api-client";
import { Button, ChevronLeftIcon, ConfirmDialog, EmptyState, formatMoney, formatShortDate, LoadError, PageHeader, PlusIcon, Sheet } from "@finwish/ui";
import { categoryLabel } from "./categories";
import { currentMonth, today } from "./dates";
import { frequencyShort } from "./frequency";
import { useMonthSummary, useRecurring, useRemoveRecurring } from "./hooks";
import { RecordEditor } from "./RecordEditor";
import { MovementRow } from "./RecordList";
import { RecurringForm } from "./RecurringForm";

const nameOf = (item: RecurringView) => item.description || categoryLabel(item.category);

/** Alquiler, sueldo, suscripciones: lo que se anota solo. Se agrega desde el mismo formulario de Registrar. */
export function RecurringPage() {
  const user = useAuth((s) => s.user);
  const recurring = useRecurring();
  const summary = useMonthSummary(currentMonth());
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<RecurringView | null>(null);
  const [removing, setRemoving] = useState<RecurringView | null>(null);
  const remove = useRemoveRecurring();
  if (!user) return null;

  const items = recurring.data?.items ?? [];
  const upcoming = Number(summary.data?.upcomingExpenses ?? 0);

  return (
    <AppShell>
      <PageHeader title="Lo que se repite" subtitle="Se anota solo cuando llega el día" />
      <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pt-3">
        <Link to="/registros" className="-ml-1 inline-flex min-h-touch items-center gap-1 self-start text-sm font-bold text-brand-link">
          <ChevronLeftIcon size={18} />
          Registros
        </Link>

        {upcoming > 0 ? (
          <p className="rounded-card border-pop border-outline bg-surface p-4 text-sm text-muted shadow-pop">
            De acá a fin de mes se van a anotar{" "}
            <strong className="font-display text-base font-extrabold text-ink">{formatMoney(summary.data?.upcomingExpenses ?? "0", user.currencyCode)}</strong>{" "}
            en gastos. Ya están descontados de lo que podés gastar por día.
          </p>
        ) : null}

        <Button className="min-h-[52px] w-full font-display text-base font-extrabold" onClick={() => setAdding(true)}>
          <PlusIcon strokeWidth={3} />
          Agregar
        </Button>

        {recurring.isPending ? (
          <p role="status" className="font-semibold text-muted">
            Cargando…
          </p>
        ) : recurring.isError ? (
          <LoadError onRetry={() => void recurring.refetch()}>{errorMessage(recurring.error, "No pudimos cargar los que se repiten.")}</LoadError>
        ) : items.length === 0 ? (
          <EmptyState title="Nada se repite todavía.">Cargá el alquiler, el sueldo o una suscripción una sola vez y se anotan solos.</EmptyState>
        ) : (
          <ul className="divide-y-2 divide-track">
            {items.map((item) => (
              <MovementRow
                key={item.id}
                type={item.type}
                category={item.category}
                name={nameOf(item)}
                amount={formatMoney(item.amount, item.currency)}
                details={[frequencyShort[item.frequency], `próximo ${item.nextDate <= today() ? "hoy" : formatShortDate(item.nextDate)}`]}
                onEdit={() => setEditing(item)}
                onRemove={() => {
                  remove.reset();
                  setRemoving(item);
                }}
              />
            ))}
          </ul>
        )}
      </main>

      {adding ? (
        <RecordEditor record={null} baseCurrency={user.currencyCode} initialRepeat="MONTHLY" onClose={() => setAdding(false)} />
      ) : null}
      {editing ? (
        <Sheet title="Editar lo que se repite" subtitle="Cambia los que vienen. Los ya anotados quedan igual." onClose={() => setEditing(null)}>
          <RecurringForm item={editing} baseCurrency={user.currencyCode} onDone={() => setEditing(null)} />
        </Sheet>
      ) : null}
      {removing ? (
        <ConfirmDialog
          title="¿Seguro que querés que deje de repetirse?"
          confirmLabel="Sí, borrar"
          busyLabel="Borrando…"
          busy={remove.isPending}
          error={remove.error ? errorMessage(remove.error, "No se pudo borrar.") : null}
          onConfirm={() => remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
          onClose={() => setRemoving(null)}
        >
          <p className="break-words text-base font-bold text-ink">
            {nameOf(removing)}, {formatMoney(removing.amount, removing.currency)}
          </p>
          <p className="mt-1">No se va a anotar más. Los que ya anotaste quedan en Registros.</p>
        </ConfirmDialog>
      ) : null}
    </AppShell>
  );
}
