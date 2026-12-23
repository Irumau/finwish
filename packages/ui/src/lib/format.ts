/** Formatea un importe que viene del API como texto ("12500.50"). Solo para mostrar, nunca para calcular. */
export function formatMoney(amount: string, currency: string): string {
  const value = Number(amount);
  if (Number.isNaN(value)) return amount;
  // Importes enteros sin decimales ("$ 80.000"); con centavos, siempre dos ("$ 12.500,50").
  const whole = Number.isInteger(value);
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency,
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(value);
  } catch {
    return `${currency} ${amount}`;
  }
}

export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * "30 jun". Un día suelto ("2027-06-30") se arma con partes locales para que la zona horaria no lo corra;
 * un momento con hora ("2027-06-30T03:00:00.000Z") se muestra en el día local de la persona.
 */
export function formatShortDate(isoDate: string): string {
  if (isoDate.includes("T")) {
    const moment = new Date(isoDate);
    return Number.isNaN(moment.getTime()) ? isoDate : shortDay(moment);
  }
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return shortDay(new Date(year, month - 1, day));
}

const shortDay = (date: Date) =>
  new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short" }).format(date).replace(".", "");
