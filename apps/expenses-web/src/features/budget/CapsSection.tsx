import { useState } from "react";
import type { BudgetView, FinanceSummary } from "@finwish/shared-types";
import { errorMessage } from "@finwish/api-client";
import { Button, ConfirmDialog, EmptyState, formatMoney, LoadError, PencilIcon, PlusIcon, Sheet, TrashIcon } from "@finwish/ui";
import { categoryLabel } from "../records/categories";
import { RowAction } from "../records/RecordList";
import { CapForm } from "./CapForm";
import { byUse, CapRow } from "./CapRow";
import { useCaps, useRemoveCap } from "./hooks";

/** Modo Detallado: los topes de cada categoría. */
export function CapsSection({ month, currency }: { month: FinanceSummary | undefined; currency: string }) {
  const caps = useCaps();
  const remove = useRemoveCap();
  /** undefined = cerrada; null = tope nuevo. */
  const [editing, setEditing] = useState<BudgetView | null | undefined>(undefined);
  const [removing, setRemoving] = useState<BudgetView | null>(null);

  return (
    <section aria-label="Tus topes" className="flex flex-col gap-5">
      <Button className="min-h-[52px] w-full font-display text-base font-extrabold" onClick={() => setEditing(null)}>
        <PlusIcon strokeWidth={3} />
        Agregar tope
      </Button>
      {caps.isPending ? (
        <p role="status" className="font-semibold text-muted">
          Cargando…
        </p>
      ) : caps.isError ? (
        <LoadError onRetry={() => void caps.refetch()}>{errorMessage(caps.error, "No pudimos cargar tus topes.")}</LoadError>
      ) : caps.data.budgets.length === 0 ? (
        <EmptyState title="Todavía no pusiste topes.">Empezá por la categoría en la que más se te va. Se repite todos los meses.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-5">
          {byUse(caps.data.budgets).map((cap) => (
            <CapRow
              key={cap.id}
              cap={cap}
              currency={currency}
              actions={
                <div className="-my-2 -mr-2 flex shrink-0">
                  <RowAction label={`Editar tope de ${categoryLabel(cap.category)}`} onClick={() => setEditing(cap)}>
                    <PencilIcon />
                  </RowAction>
                  <RowAction
                    label={`Borrar tope de ${categoryLabel(cap.category)}`}
                    onClick={() => {
                      remove.reset();
                      setRemoving(cap);
                    }}
                  >
                    <TrashIcon />
                  </RowAction>
                </div>
              }
            />
          ))}
        </ul>
      )}

      {editing !== undefined ? (
        <Sheet
          title={editing ? `Tope de ${categoryLabel(editing.category)}` : "Agregar tope"}
          subtitle="Pasarte no bloquea nada: te ayuda a mirar."
          onClose={() => setEditing(undefined)}
        >
          <CapForm cap={editing} month={month} currency={currency} onDone={() => setEditing(undefined)} />
        </Sheet>
      ) : null}
      {removing ? (
        <ConfirmDialog
          title="¿Seguro que querés borrar este tope?"
          confirmLabel="Sí, borrar"
          busyLabel="Borrando…"
          busy={remove.isPending}
          error={remove.error ? errorMessage(remove.error, "No se pudo borrar.") : null}
          onConfirm={() => remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
          onClose={() => setRemoving(null)}
        >
          <p className="break-words text-base font-bold text-ink">
            {categoryLabel(removing.category)}, {formatMoney(removing.limitAmount, currency)} por mes
          </p>
          <p className="mt-1">Tus gastos anotados quedan como están.</p>
        </ConfirmDialog>
      ) : null}
    </section>
  );
}
