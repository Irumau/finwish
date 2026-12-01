const DAY_MS = 24 * 60 * 60 * 1000;

/** "2026-11-30" → inicio de ese día y inicio del día siguiente (UTC). */
export function dayRange(date: string): { start: Date; endExclusive: Date } {
  const start = new Date(`${date}T00:00:00Z`);
  const endExclusive = new Date(start.getTime() + DAY_MS);
  return { start, endExclusive };
}

/** Mes actual: del día 1 al último día, como "YYYY-MM-DD". */
export function currentMonthRange(now = new Date()): { from: string; to: string } {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth(); // 0 a 11

  const first = new Date(Date.UTC(year, month, 1));
  const last = new Date(Date.UTC(year, month + 1, 0)); // día 0 del mes siguiente = último del actual

  return {
    from: first.toISOString().slice(0, 10),
    to: last.toISOString().slice(0, 10),
  };
}