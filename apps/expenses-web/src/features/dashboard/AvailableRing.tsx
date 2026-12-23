import type { ReactNode } from "react";
import type { FinanceSummary } from "@finwish/shared-types";
import { formatMoney } from "@finwish/ui";
import { daysLeftInMonth } from "../records/dates";

const RADIUS = 76;
const STROKE = 14;
const LENGTH = 2 * Math.PI * RADIUS;
const GAP = 4;

/** Un tramo del anillo con puntas redondas: se acorta lo que suman las puntas para que no pise al siguiente. */
function Arc({ from, share, color }: { from: number; share: number; color: string }) {
  if (share <= 0) return null;
  const visible = Math.max(0.01, share * LENGTH - STROKE - GAP);
  return (
    <circle
      cx="86"
      cy="86"
      r={RADIUS}
      stroke={color}
      strokeWidth={STROKE}
      strokeLinecap="round"
      strokeDasharray={`${visible} ${LENGTH}`}
      strokeDashoffset={-(from * LENGTH + (STROKE + GAP) / 2)}
      transform="rotate(-90 86 86)"
    />
  );
}

/** El importe entra siempre en el hueco del anillo: cuanto más largo, más chico. */
const amountSize = (text: string) => (text.length <= 7 ? "text-[30px]" : text.length <= 9 ? "text-[26px]" : text.length <= 12 ? "text-[20px]" : "text-base");

/** "44 %"; algo que existe pero no llega a 1 dice "<1 %". */
const percentText = (share: number) => (share > 0 && share < 0.01 ? "<1 %" : `${Math.round(share * 100)} %`);

/**
 * Disponible real del mes: ingresos menos gastos y ahorro a metas. El anillo es el total de ingresos.
 * Nunca es una alarma: si no hay ingresos anotados, o los gastos los superan, sugiere anotar lo que falte.
 */
export function AvailableRing({ summary, onAddIncome }: { summary: FinanceSummary | undefined; onAddIncome: () => void }) {
  const income = Number(summary?.income ?? 0);
  const spent = summary ? Number(summary.expenses.fixed) + Number(summary.expenses.variable) : 0;
  const saved = Number(summary?.saving.total ?? 0);
  const available = Number(summary?.available ?? 0);
  const whole = Math.max(income, spent + saved) || 1;

  // Desde el millón, sin centavos: no entran y no cambian nada
  const absolute = Math.abs(available);
  const shown = absolute >= 1_000_000 ? String(Math.floor(absolute)) : absolute.toFixed(2);
  const amount = !summary ? "…" : `${available < 0 ? "− " : ""}${formatMoney(shown, summary.currency)}`;
  // Sin centavos: es una guía, no una cuenta
  const daily = summary && available > 0 ? formatMoney(String(Math.floor(available / daysLeftInMonth())), summary.currency) : null;

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div className="relative h-[172px] w-[172px]">
        <svg width="172" height="172" viewBox="0 0 172 172" fill="none" aria-hidden="true">
          <circle cx="86" cy="86" r={RADIUS} stroke="var(--color-band-accent)" strokeWidth={STROKE} />
          <Arc from={0} share={spent / whole} color="var(--color-ring-spent)" />
          <Arc from={spent / whole} share={saved / whole} color="var(--color-ring-saved)" />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="text-xs font-semibold text-band-text">Disponible real</p>
          <p className={`whitespace-nowrap font-display font-extrabold leading-tight tabular-nums tracking-tight ${amountSize(amount)}`}>
            {amount}
          </p>
          {daily ? <p className="text-xs font-bold text-band-text">≈ {daily} al día</p> : null}
        </div>
      </div>

      {summary && income > 0 ? (
        <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs font-semibold">
          <Legend color="var(--color-ring-spent)">Gastos {available >= 0 ? percentText(spent / income) : null}</Legend>
          <Legend color="var(--color-ring-saved)">Ahorro a metas {available >= 0 ? percentText(saved / income) : null}</Legend>
        </ul>
      ) : null}
      {summary && available <= 0 ? (
        <button
          type="button"
          onClick={onAddIncome}
          className="min-h-touch text-sm font-bold text-white underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
        >
          {income > 0 ? "¿Te falta anotar un ingreso?" : "Anotá un ingreso para calcularlo"}
        </button>
      ) : null}
    </div>
  );
}

function Legend({ color, children }: { color: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-[3px]" style={{ background: color }} />
      {children}
    </li>
  );
}
