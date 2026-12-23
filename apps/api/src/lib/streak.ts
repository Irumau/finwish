const DAY = 86_400_000;
const minusDays = (day: string, count: number) => new Date(Date.parse(`${day}T00:00:00Z`) - count * DAY).toISOString().slice(0, 10);

/**
 * Cuántos días seguidos terminan hoy (o ayer, si hoy todavía no anotó nada: la racha no se pierde hasta que termine el día).
 * `days`: días distintos como "YYYY-MM-DD", en cualquier orden.
 */
export function currentStreak(days: string[], today: string): number {
  const logged = new Set(days);
  const last = logged.has(today) ? 0 : 1;
  let count = 0;
  while (logged.has(minusDays(today, last + count))) count++;
  return count;
}

/** Los días anotados entre los últimos siete, contando hoy. */
export function recentDays(days: string[], today: string): string[] {
  const first = minusDays(today, 6);
  return days.filter((day) => day >= first && day <= today).sort().reverse();
}
