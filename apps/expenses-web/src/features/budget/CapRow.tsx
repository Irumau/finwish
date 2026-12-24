import type { ReactNode } from "react";
import type { BudgetView } from "@finwish/shared-types";
import { CategoryIcon, categoryLabel } from "../records/categories";
import { Bar } from "./Bar";
import { guideMoney, toCents } from "./money";

/** El tope del mes con lo que se arrastró. */
export const capTotal = (cap: BudgetView) => toCents(cap.limitAmount) + toCents(cap.carried);

/** Primero los más usados, que son los que conviene mirar. */
export const byUse = (caps: BudgetView[]) =>
  [...caps].sort((a, b) => toCents(b.spent) / capTotal(b) - toCents(a.spent) / capTotal(a));

/** Un tope con su barra. En la pantalla de presupuesto lleva el detalle y las acciones. */
export function CapRow({ cap, currency, actions }: { cap: BudgetView; currency: string; actions?: ReactNode }) {
  const total = capTotal(cap);
  const spent = toCents(cap.spent);
  const carried = toCents(cap.carried);
  const rest = total - spent;
  const status = rest >= 0 ? `Te quedan ${guideMoney(rest, currency)}` : `${guideMoney(-rest, currency)} más de lo pensado`;

  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <span aria-hidden="true" className="shrink-0 text-brand-purple">
          <CategoryIcon category={cap.category} />
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
          <h3 className="min-w-0 break-words font-bold text-ink">{categoryLabel(cap.category)}</h3>
          <p className="text-sm font-bold text-ink">{status}</p>
        </div>
        {actions}
      </div>
      <Bar used={spent} target={total} />
      {actions ? (
        <p className="text-[13px] font-semibold text-muted">
          Gastaste {guideMoney(spent, currency)} de {guideMoney(total, currency)}
          {carried > 0 ? `, con ${guideMoney(carried, currency)} que te sobraron` : ""}
        </p>
      ) : null}
    </li>
  );
}
