import { guideProgress, type BudgetSettings, type FinanceSummary } from "@finwish/shared-types";
import { Bar } from "./Bar";
import { guideMoney } from "./money";

/** Las tres partes del modo Guía. `compact` (Inicio) deja solo lo que falta o sobra de cada una. */
export function GuideBars({ month, settings, compact = false }: { month: FinanceSummary; settings: BudgetSettings; compact?: boolean }) {
  const { needs, wants, savings } = guideProgress(month, settings);
  const { currency } = month;
  const rows = [
    { name: "Necesidades", percent: settings.needsPercent, ...needs, saving: false },
    { name: "Gustos", percent: settings.wantsPercent, ...wants, saving: false },
    { name: "Ahorro", percent: 100 - settings.needsPercent - settings.wantsPercent, ...savings, saving: true },
  ];

  return (
    <ul className={`flex flex-col ${compact ? "gap-3" : "gap-5"}`}>
      {rows.map(({ name, percent, target, used, saving }) => {
        const rest = target - used;
        const status = saving
          ? rest > 0
            ? `Te faltan ${guideMoney(rest, currency)}`
            : "¡Completo!"
          : rest >= 0
            ? `Te quedan ${guideMoney(rest, currency)}`
            : `${guideMoney(-rest, currency)} más de lo pensado`;
        return (
          <li key={name} className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 className="font-bold text-ink">
                {name} <span className="font-semibold text-muted">{percent} %</span>
              </h3>
              <p className="text-sm font-bold text-ink">{status}</p>
            </div>
            <Bar used={used} target={target} saving={saving} />
            {compact ? null : (
              <p className="text-[13px] font-semibold text-muted">
                {saving ? "Aportaste" : "Gastaste"} {guideMoney(used, currency)} de {guideMoney(target, currency)}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
