import { todayIn } from "./dates";
import type { SavingsGoalView } from "./wishlist.views";

/** Días de aportes que se miran para calcular el ritmo: lo reciente dice más que lo de hace un año. */
export const PACE_DAYS = 90;
const MONTH = 30;
const DAY = 86_400_000;
/** Más lejos que esto la fecha no ayuda, desanima: no se muestra. */
const MAX_DAYS = 5 * 365;

/**
 * Cuánto se viene aportando por mes, en centavos. null con menos de dos aportes: con uno solo no hay ritmo.
 * Se divide por al menos un mes, para que dos aportes en una semana no prometan una fecha imposible.
 */
export function monthlyPace({ recent, contributions, ageDays }: { recent: number; contributions: number; ageDays: number }): number | null {
  if (contributions < 2) return null;
  return Math.round((recent / Math.min(PACE_DAYS, Math.max(MONTH, ageDays))) * MONTH);
}

const addDays = (day: string, count: number) => new Date(Date.parse(day) + count * DAY).toISOString().slice(0, 10);
const toCents = (amount: string) => Math.round(Number(amount) * 100);

/** El día en que se llega a la meta con ese ritmo, o null si no se puede decir. */
export function arrivalDay(remaining: number, pace: number | null, today: string): string | null {
  if (pace === null || pace <= 0 || remaining <= 0) return null;
  const days = Math.ceil((remaining / pace) * MONTH);
  return days > MAX_DAYS ? null : addDays(today, days);
}

/** "este mes", "en marzo", "en marzo de 2028" (el año, solo si falta más de uno). */
export function monthText(day: string, today: string): string {
  if (day.slice(0, 7) === today.slice(0, 7)) return "este mes";
  const date = new Date(`${day}T12:00:00Z`);
  const month = new Intl.DateTimeFormat("es-AR", { month: "long", timeZone: "UTC" }).format(date);
  const far = (Date.parse(day) - Date.parse(today)) / DAY > 330;
  return `en ${month}${far ? ` de ${date.getUTCFullYear()}` : ""}`;
}

export type GoalForecast = {
  /** "este mes", "en marzo"… null si todavía no hay ritmo. */
  arrival: string | null;
  /** El texto completo para mostrar, o null si no hay nada útil para decir. */
  text: string | null;
};

/**
 * "A este ritmo llegás en marzo". Se recalcula con cada aporte; nunca reta: si la fecha que puso la persona no se llega
 * a cumplir, dice cuánto hace falta por mes.
 */
export function goalForecast(
  goal: Pick<SavingsGoalView, "remaining" | "saved" | "targetDate" | "monthlyPace" | "reached" | "status">,
  money: (amount: string) => string,
  today = todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone),
): GoalForecast {
  if (goal.reached || goal.status !== "ACTIVE") return { arrival: null, text: null };
  const remaining = toCents(goal.remaining);
  const day = arrivalDay(remaining, goal.monthlyPace === null ? null : toCents(goal.monthlyPace), today);
  const arrival = day ? monthText(day, today) : null;
  const target = goal.targetDate && goal.targetDate > today ? goal.targetDate : null;

  const parts: string[] = [];
  if (arrival) parts.push(`A este ritmo llegás ${arrival}${target && day && day <= target ? ", a tiempo para tu fecha" : ""}.`);
  if (target && (!day || day > target)) {
    const months = Math.max(1, (Date.parse(target) - Date.parse(today)) / DAY / MONTH);
    const [, month = "", date = ""] = target.split("-");
    // Hacia arriba y sin centavos: es una guía
    parts.push(`Para llegar el ${Number(date)}/${Number(month)}, sumá ${money(String(Math.ceil(remaining / months / 100)))} por mes.`);
  }
  if (parts.length === 0 && goal.monthlyPace === null && Number(goal.saved) > 0) parts.push("Con otro aporte te decimos cuándo llegás.");
  return { arrival, text: parts.length > 0 ? parts.join(" ") : null };
}
