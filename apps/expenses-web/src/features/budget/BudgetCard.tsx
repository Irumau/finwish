import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { BudgetSettings, FinanceSummary } from "@finwish/shared-types";
import { ChevronRightIcon } from "@finwish/ui";
import { byUse, CapRow } from "./CapRow";
import { GuideBars } from "./GuideBars";
import { useCaps } from "./hooks";

const SHOWN = 3;

/** El presupuesto en Inicio, según el modo. En Ligero es solo la entrada para elegir otro. */
export function BudgetCard({ settings, month }: { settings: BudgetSettings; month: FinanceSummary }) {
  const caps = useCaps(settings.mode === "DETAILED");

  if (settings.mode === "LIGHT") return <Shell link="Organizar mi mes con un presupuesto" />;
  if (settings.mode === "GUIDED") {
    return (
      <Shell link="Ver presupuesto">
        {Number(month.income) === 0 ? (
          <p className="text-sm text-muted">Anotá un ingreso de este mes y lo repartimos en tres.</p>
        ) : (
          <GuideBars compact month={month} settings={settings} />
        )}
      </Shell>
    );
  }
  const items = caps.data ? byUse(caps.data.budgets) : [];
  return (
    <Shell link={caps.data && items.length === 0 ? "Poner mi primer tope" : items.length > SHOWN ? `Ver los ${items.length} topes` : "Ver presupuesto"}>
      {items.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {items.slice(0, SHOWN).map((cap) => (
            <CapRow key={cap.id} cap={cap} currency={month.currency} />
          ))}
        </ul>
      ) : null}
    </Shell>
  );
}

function Shell({ link, children }: { link: string; children?: ReactNode }) {
  return (
    <section aria-label="Presupuesto" className="flex flex-col gap-2 rounded-card border-pop border-outline bg-surface px-4 py-2 shadow-pop">
      {children ? <div className="pt-2">{children}</div> : null}
      <Link to="/presupuesto" className="flex min-h-touch items-center justify-between gap-2 text-sm font-bold text-brand-link">
        {link}
        <ChevronRightIcon size={18} />
      </Link>
    </section>
  );
}
