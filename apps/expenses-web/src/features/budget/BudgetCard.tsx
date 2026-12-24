import type { BudgetSettings, FinanceSummary } from "@finwish/shared-types";
import { EmptySection, Section, sectionCard } from "../dashboard/Section";
import { byUse, CapRow } from "./CapRow";
import { GuideBars } from "./GuideBars";
import { useCaps } from "./hooks";

const SHOWN = 3;
const page = "/presupuesto";

/** El presupuesto en Inicio, según el modo. En Ligero es solo la invitación a elegir otro. */
export function BudgetCard({ settings, month }: { settings: BudgetSettings; month: FinanceSummary }) {
  const caps = useCaps(settings.mode === "DETAILED");

  if (settings.mode === "LIGHT") {
    return (
      <EmptySection title="Presupuesto" action={{ to: page, label: "Elegir mi presupuesto" }}>
        Repartí tus ingresos o ponele un tope a lo que quieras cuidar.
      </EmptySection>
    );
  }
  if (settings.mode === "GUIDED") {
    return (
      <Section title="Presupuesto" link={{ to: page, label: "Ver" }}>
        {Number(month.income) === 0 ? (
          <p className="text-sm text-muted">Anotá un ingreso de este mes y lo repartimos en tres.</p>
        ) : (
          <div className={sectionCard}>
            <GuideBars compact month={month} settings={settings} />
          </div>
        )}
      </Section>
    );
  }
  const items = caps.data ? byUse(caps.data.budgets) : [];
  if (caps.data && items.length === 0) {
    return (
      <EmptySection title="Presupuesto" action={{ to: page, label: "Poner mi primer tope" }}>
        Elegí una categoría y hasta cuánto querés gastar por mes.
      </EmptySection>
    );
  }
  return (
    <Section title="Presupuesto" link={{ to: page, label: items.length > SHOWN ? `Ver los ${items.length}` : "Ver" }}>
      {items.length > 0 ? (
        <ul className={`flex flex-col gap-3 ${sectionCard}`}>
          {items.slice(0, SHOWN).map((cap) => (
            <CapRow key={cap.id} cap={cap} currency={month.currency} />
          ))}
        </ul>
      ) : null}
    </Section>
  );
}
