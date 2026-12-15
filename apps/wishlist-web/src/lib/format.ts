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

/** "2027-06-30" -> "30 jun". Se arma con partes locales para que la zona horaria no corra el día. */
export function formatShortDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return isoDate;
  return new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short" })
    .format(new Date(year, month - 1, day))
    .replace(".", "");
}
