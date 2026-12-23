// Días y meses en la zona horaria de la persona. Un día es "2026-12-23". Los usan la API y el worker.

/** Diferencia entre la hora local de `timeZone` y UTC en ese instante, en ms (Buenos Aires: −3 h). */
function offsetAt(instant: number, timeZone: string): number {
  // "sv-SE" escribe la fecha como 2026-12-23 16:31:00: alcanza con leerla como si fuera UTC
  const local = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short", timeStyle: "medium" }).format(instant);
  return Date.parse(`${local.replace(" ", "T")}Z`) - Math.floor(instant / 1000) * 1000;
}

/** El instante en que empieza ese día en la zona horaria. */
function startOfDay(date: string, timeZone: string): Date {
  const asUtc = Date.parse(`${date}T00:00:00Z`);
  // Dos vueltas: la segunda corrige los días en que cambia el horario de verano
  const first = asUtc - offsetAt(asUtc, timeZone);
  return new Date(asUtc - offsetAt(first, timeZone));
}

/** "2026-11-30" → inicio de ese día y del siguiente, en la zona horaria de la persona. */
export function dayRange(date: string, timeZone = "UTC"): { start: Date; endExclusive: Date } {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return { start: startOfDay(date, timeZone), endExclusive: startOfDay(next.toISOString().slice(0, 10), timeZone) };
}

/** El día de hoy en esa zona horaria, como "YYYY-MM-DD". */
export const todayIn = (timeZone = "UTC", now = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short" }).format(now);

/** Mes actual en esa zona horaria: del día 1 al último día, como "YYYY-MM-DD". */
export function currentMonthRange(now = new Date(), timeZone = "UTC"): { from: string; to: string } {
  const today = todayIn(timeZone, now);
  const [year = 0, month = 1] = today.split("-").map(Number);
  const last = new Date(Date.UTC(year, month, 0)); // día 0 del mes siguiente = último del actual
  return { from: `${today.slice(0, 7)}-01`, to: last.toISOString().slice(0, 10) };
}
