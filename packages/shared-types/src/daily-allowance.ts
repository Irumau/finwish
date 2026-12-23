/**
 * Cuánto se puede gastar hoy sin tocar lo separado para metas. Todo en centavos.
 *
 * El disponible (que ya descuenta el ahorro a metas) se reparte en partes iguales entre los días que le quedan al mes.
 * `spentToday` son solo los gastos variables de hoy: uno fijo, como el alquiler, baja un poco todos los días en vez de
 * comerse el de hoy. Lo gastado hoy se vuelve a sumar antes de repartir, para que el límite no cambie en el día.
 */
export function dailyAllowance({ available, spentToday, daysLeft }: { available: number; spentToday: number; daysLeft: number }) {
  const limit = Math.max(0, Math.floor((available + spentToday) / daysLeft));
  return {
    /** Lo que correspondía gastar hoy. */
    limit,
    /** Lo que todavía queda de hoy; nunca más que el disponible ni menos que cero. */
    left: Math.max(0, Math.min(limit - spentToday, available)),
    /** Por día desde mañana, si hoy no se gasta nada más. null el último día del mes. */
    fromTomorrow: daysLeft > 1 ? Math.max(0, Math.floor(available / (daysLeft - 1))) : null,
  };
}
