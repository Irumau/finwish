import { Button, ChevronRightIcon } from "@finwish/ui";
import { dailyAllowance, savingsToReserve, type BudgetSettings, type FinanceSummary } from "@finwish/shared-types";
import { guideMoney as money, toCents as cents } from "../budget/money";
import { daysLeftInMonth } from "../records/dates";

/**
 * "Hoy podés gastar hasta $ X sin tocar tu ahorro". Pasarse no es una falta: se dice cuánto queda por día desde mañana.
 * Sin ingresos anotados no hay nada que repartir: en su lugar va `FirstIncome`.
 */
export function DailyLimit({ month, day, settings }: { month: FinanceSummary; day: FinanceSummary; settings: BudgetSettings }) {
  const { currency } = month;
  const upcoming = cents(month.upcomingExpenses);
  // Lo que se va a anotar solo de acá a fin de mes ya tiene dueño
  // y, en el modo Guía, tampoco se toca lo que falta aportar para completar el ahorro del mes
  const reserved = savingsToReserve(month, settings);
  const available = cents(month.available) - upcoming - reserved;
  const spentToday = cents(day.expenses.variable);
  const daysLeft = daysLeftInMonth();
  const { limit, left, fromTomorrow } = dailyAllowance({ available, spentToday, daysLeft });

  const breakdown = (
    <Breakdown
      rows={[
        ["Tu disponible real", cents(month.available)],
        ["Lo que ya gastaste hoy", spentToday],
        ["Se anota solo este mes", -upcoming],
        ["Para completar tu ahorro", -reserved],
      ]}
      total={[daysLeft > 1 ? `Repartido en ${daysLeft} días` : "Para hoy, último día del mes", limit]}
      currency={currency}
    />
  );

  if (left <= 0) {
    return (
      <section aria-label="Cuánto podés gastar hoy" className={`${card} bg-semaphore-yellow`}>
        <h2 className="font-display text-xl font-extrabold leading-tight">
          {available > 0 ? "Ya usaste lo de hoy" : "Ya usaste el disponible del mes"}
        </h2>
        <p className="text-sm font-semibold">
          {available > 0 && fromTomorrow !== null
            ? `Tu ahorro sigue intacto. Desde mañana podés gastar hasta ${money(fromTomorrow, currency)} por día.`
            : "Lo que gastes de acá a fin de mes ya saldría de tu ahorro."}
        </p>
        {breakdown}
      </section>
    );
  }

  const used = Math.min(100, Math.round((spentToday / limit) * 100));
  return (
    <section aria-label="Cuánto podés gastar hoy" className={`${card} bg-semaphore-green`}>
      <h2 className="text-sm font-bold">{spentToday > 0 ? "Hoy todavía podés gastar hasta" : "Hoy podés gastar hasta"}</h2>
      <p className="break-words font-display text-[34px] font-extrabold leading-none tabular-nums tracking-tight">{money(left, currency)}</p>
      <p className="text-sm font-bold">sin tocar tu ahorro</p>
      {spentToday > 0 ? (
        <>
          <div aria-hidden="true" className="mt-1 h-3 overflow-hidden rounded-full border-pop border-[#1b1033] bg-white/60">
            <div className="h-full bg-[#1b1033]" style={{ width: `${used}%` }} />
          </div>
          <p className="text-xs font-semibold">
            Ya gastaste {money(spentToday, currency)} de los {money(limit, currency)} de hoy.
          </p>
        </>
      ) : null}
      {breakdown}
    </section>
  );
}

const card = "flex flex-col gap-1 rounded-card border-pop border-outline px-4 pb-1 pt-4 text-on-pink shadow-pop";

/** La cuenta, para quien la quiera ver: une el número del anillo con el de hoy. Los renglones en cero no se muestran. */
function Breakdown({ rows, total, currency }: { rows: [string, number][]; total: [string, number]; currency: string }) {
  const amount = (value: number, sign = "") => `${value < 0 ? "− " : sign}${money(Math.abs(value), currency)}`;
  return (
    <details className="group">
      <summary className="flex min-h-touch cursor-pointer list-none items-center gap-1 text-sm font-bold [&::-webkit-details-marker]:hidden">
        ¿De dónde sale?
        <span aria-hidden="true" className="transition-transform group-open:rotate-90">
          <ChevronRightIcon size={18} />
        </span>
      </summary>
      <dl className="flex flex-col gap-1 pb-3 text-[13px] font-semibold">
        {rows
          .filter(([, value], index) => index === 0 || value !== 0)
          .map(([label, value], index) => (
            <div key={label} className="flex justify-between gap-3">
              <dt>{label}</dt>
              <dd className="shrink-0 tabular-nums">{amount(value, index === 0 ? "" : "+ ")}</dd>
            </div>
          ))}
        <div className="mt-1 flex justify-between gap-3 border-t-pop border-[#1b1033] pt-1.5 font-bold">
          <dt>{total[0]}</dt>
          <dd className="shrink-0 tabular-nums">{amount(total[1])}</dd>
        </div>
      </dl>
    </details>
  );
}

/** El primer paso de cada mes: sin un ingreso no se puede decir cuánto gastar. */
export function FirstIncome({ onAdd }: { onAdd: () => void }) {
  return (
    <section aria-labelledby="first-income" className="flex flex-col gap-3 rounded-card border-pop border-outline bg-surface p-4 shadow-pop">
      <div>
        <h2 id="first-income" className="font-display text-xl font-extrabold leading-tight text-ink">
          ¿Cuánto te entró este mes?
        </h2>
        <p className="mt-1 text-sm text-muted">Con eso te decimos cuánto podés gastar por día sin tocar tu ahorro.</p>
      </div>
      <Button className="min-h-[52px] font-display text-base font-extrabold" onClick={onAdd}>
        Anotar un ingreso
      </Button>
    </section>
  );
}
