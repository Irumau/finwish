import { dailyAllowance, type FinanceSummary } from "@finwish/shared-types";
import { formatMoney } from "@finwish/ui";
import { daysLeftInMonth } from "../records/dates";

const cents = (amount: string) => Math.round(Number(amount) * 100);

/** Desde 100 se redondea para abajo, sin centavos: es un límite para recordar, no una cuenta. */
const money = (value: number, currency: string) =>
  formatMoney(value >= 100_00 ? String(Math.floor(value / 100)) : (value / 100).toFixed(2), currency);

/**
 * "Hoy podés gastar hasta $ X sin tocar tu ahorro". Pasarse no es una falta: se dice cuánto queda por día desde mañana.
 * Sin ingresos anotados no hay nada que repartir y no aparece (el anillo ya invita a anotar uno).
 */
export function DailyLimit({ month, day }: { month: FinanceSummary; day: FinanceSummary }) {
  if (cents(month.income) === 0) return null;
  const { currency } = month;
  const upcoming = cents(month.upcomingExpenses);
  // Lo que se va a anotar solo de acá a fin de mes ya tiene dueño
  const available = cents(month.available) - upcoming;
  const spentToday = cents(day.expenses.variable);
  const daysLeft = daysLeftInMonth();
  const { limit, left, fromTomorrow } = dailyAllowance({ available, spentToday, daysLeft });

  if (left <= 0) {
    return (
      <section aria-label="Cuánto podés gastar hoy" className={`${card} bg-semaphore-yellow`}>
        <h2 className="font-display text-xl font-extrabold leading-tight">
          {available > 0 ? "Ya usaste lo de hoy" : "Ya usaste el disponible del mes"}
        </h2>
        <p className="text-sm font-semibold">
          {available > 0 && fromTomorrow !== null
            ? `Tu ahorro sigue intacto. Desde mañana podés gastar hasta ${money(fromTomorrow, currency)} por día.`
            : `${upcoming > 0 ? `Contando ${money(upcoming, currency)} que se anotan solos este mes. ` : ""}Lo que gastes de acá a fin de mes ya saldría de tu ahorro.`}
        </p>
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
      ) : (
        <p className="text-xs font-semibold">
          {daysLeft > 1 ? `Es tu disponible repartido en los ${daysLeft} días que le quedan al mes.` : "Es todo tu disponible: hoy termina el mes."}
        </p>
      )}
      {upcoming > 0 ? <p className="text-xs font-semibold">Ya descuenta {money(upcoming, currency)} que se anotan solos este mes.</p> : null}
    </section>
  );
}

const card = "flex flex-col gap-1 rounded-card border-pop border-outline p-4 text-on-pink shadow-pop";
