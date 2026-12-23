// Días y meses en la hora local de la persona. Un día es "2026-12-23" y un mes, "2026-12".

const pad = (n: number) => String(n).padStart(2, "0");

export const dayOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const today = () => dayOf(new Date());
export const currentMonth = () => today().slice(0, 7);

function parts(month: string): [year: number, index: number] {
  const [year = 1970, number = 1] = month.split("-").map(Number);
  return [year, number - 1];
}

export function shiftMonth(month: string, by: number): string {
  const [year, index] = parts(month);
  return dayOf(new Date(year, index + by, 1)).slice(0, 7);
}

export function monthRange(month: string): { from: string; to: string } {
  const [year, index] = parts(month);
  return { from: `${month}-01`, to: dayOf(new Date(year, index + 1, 0)) };
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Diciembre 2026". */
export function monthLabel(month: string): string {
  const [year, index] = parts(month);
  return `${capitalize(new Date(year, index, 1).toLocaleDateString("es-AR", { month: "long" }))} ${year}`;
}

/** Cuántos días le quedan al mes, contando hoy. */
export const daysLeftInMonth = () => Number(monthRange(currentMonth()).to.slice(8)) - new Date().getDate() + 1;

/** Los siete días de esta semana, de lunes a domingo. */
export function weekDays(): string[] {
  const now = new Date();
  const monday = now.getDate() - ((now.getDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, i) => dayOf(new Date(now.getFullYear(), now.getMonth(), monday + i)));
}

/** "Hoy", "Ayer" o "Lunes 21": el mes ya está arriba de la lista. */
export function dayLabel(day: string): string {
  if (day === today()) return "Hoy";
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (day === dayOf(yesterday)) return "Ayer";
  const text = new Date(`${day}T12:00:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric" });
  return capitalize(text.replace(",", ""));
}

/** "28 de diciembre"; con el año si no es este. */
export function longDay(day: string): string {
  const sameYear = day.slice(0, 4) === today().slice(0, 4);
  return new Date(`${day}T12:00:00`).toLocaleDateString("es-AR", { day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }) });
}

export function tomorrow(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return dayOf(date);
}

/**
 * Momento que se guarda para un movimiento de ese día. Si es hoy, ahora mismo (así queda arriba en la lista);
 * si es otro día, el mediodía, para que ningún cambio de zona horaria lo corra de fecha.
 */
export const momentFor = (day: string) => (day === today() ? new Date() : new Date(`${day}T12:00:00`)).toISOString();
