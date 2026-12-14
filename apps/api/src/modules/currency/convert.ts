import type { RatesSnapshot } from "./exchange-rate.provider";

// Conversión de monedas: funciones PURAS, sin Redis ni base de datos. Viven aparte de
// currency.service.ts para poder importarlas (y probarlas) sin abrir ninguna conexión.

/** Tasa de `from` a `to`. null si alguna moneda no está en las tasas. */
export function rateBetween(
  from: string,
  to: string,
  snap: RatesSnapshot,
): number | null {
  if (from === to) return 1;
  const rateFrom = snap.rates[from];
  const rateTo = snap.rates[to];
  if (!rateFrom || !rateTo) return null;
  return rateTo / rateFrom; // pasando por USD
}

/** Convierte centavos de `from` a `to`, redondeando a centavo entero. */
export function convertCents(
  cents: number,
  from: string,
  to: string,
  snap: RatesSnapshot,
): number | null {
  const rate = rateBetween(from, to, snap);
  return rate === null ? null : Math.round(cents * rate);
}
