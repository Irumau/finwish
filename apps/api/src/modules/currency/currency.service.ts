import { redis } from "../../config/redis";
import { fetchUsdRates, type RatesSnapshot } from "./exchange-rate.provider";

const CACHE_KEY = "fx:usd"; // copia fresca, con vencimiento
const LAST_KEY = "fx:usd:last"; // última copia buena, sin vencimiento (respaldo)
const TTL_SECONDS = 6 * 60 * 60;

export type RatesResult = RatesSnapshot & { stale: boolean };

/** Tasas desde el caché de Redis; si no hay, las pide al proveedor y las guarda. */
export async function getRates(): Promise<RatesResult> {
  const cached = await redis.get(CACHE_KEY);
  if (cached) return { ...(JSON.parse(cached) as RatesSnapshot), stale: false };

  try {
    const fresh = await fetchUsdRates();
    const json = JSON.stringify(fresh);
    await redis
      .multi()
      .set(CACHE_KEY, json, "EX", TTL_SECONDS)
      .set(LAST_KEY, json)
      .exec();
    return { ...fresh, stale: false };
  } catch (error) {
    // El proveedor falló: mejor tasas viejas que nada
    const last = await redis.get(LAST_KEY);
    if (last) return { ...(JSON.parse(last) as RatesSnapshot), stale: true };
    throw error;
  }
}

/** Para usos internos: si no hay tasas, devuelve null en vez de lanzar. */
export async function getRatesSafe(): Promise<RatesSnapshot | null> {
  try {
    return await getRates();
  } catch {
    return null;
  }
}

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

export type BaseConversion = { baseCents: number; rate: number };

/**
 * Convierte un monto (en centavos) de su moneda original a la moneda base del usuario.
 * Misma moneda: tasa 1, sin consultar nada. Devuelve null si hacen falta tasas y no hay.
 */
export async function convertToBase(
  cents: number,
  from: string,
  base: string,
): Promise<BaseConversion | null> {
  if (from === base) return { baseCents: cents, rate: 1 };

  const snapshot = await getRatesSafe();
  if (!snapshot) return null;

  const rate = rateBetween(from, base, snapshot);
  if (rate === null) return null;

  return { baseCents: Math.round(cents * rate), rate };
}
