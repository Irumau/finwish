import type { RawOffer } from "../providers/types";

/** Una búsqueda guardada (la misma forma en Redis y en PostgreSQL). */
export type CachedSearch = {
  provider: string;
  country: string;
  query: string;
  status: "OK" | "EMPTY" | "ERROR";
  offers: RawOffer[];
  searchedAt: number; // epoch ms
  mainPrice: number | null; // precio del producto original cuando se buscó
  mainCurrency: string | null;
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export type PolicyConfig = {
  minAgeMs: number; // antes de esto, jamás se busca de nuevo
  maxAgeMs: number; // pasado esto, se refresca SI alguien está mirando el ítem
  emptyTtlMs: number; // cuánto se recuerda un "sin resultados"
  errorTtlMs: number; // cuánto se espera antes de reintentar tras un error
  priceChangeThreshold: number; // 0.05 = 5 % de cambio en el precio original
};

// Proveedor gratuito (ej. Mercado Libre): se puede refrescar seguido.
export const FREE_POLICY: PolicyConfig = {
  minAgeMs: 12 * HOUR,
  maxAgeMs: 3 * DAY,
  emptyTtlMs: 1 * DAY,
  errorTtlMs: 10 * 60_000,
  priceChangeThreshold: 0.05,
};

// Proveedor con cuota (Serper/SerpApi): cada búsqueda cuenta, se refresca poco.
export const PAID_POLICY: PolicyConfig = {
  minAgeMs: 2 * DAY,
  maxAgeMs: 14 * DAY,
  emptyTtlMs: 3 * DAY,
  errorTtlMs: 30 * 60_000,
  priceChangeThreshold: 0.05,
};

export type Decision =
  | { action: "serve"; reason: "fresh" | "empty-cached" | "error-cooldown" }
  // kind: "first" = no había datos útiles; "refresh" = ya había y solo se actualizan
  | { action: "refresh"; kind: "first" | "refresh"; reason: "first-search" | "empty-expired" | "retry-after-error" | "price-changed" | "stale-viewed" };

/**
 * Función PURA: decide si hay que buscar o alcanza con lo guardado. No toca red ni base,
 * por eso es fácil de probar. El orden de las reglas importa (de más a menos específica).
 */
export function decide(input: {
  cached: CachedSearch | null;
  now: number;
  mainPrice: number | null;
  mainCurrency: string | null;
  recentlyViewed: boolean;
  config: PolicyConfig;
}): Decision {
  const { cached, now, config } = input;
  if (!cached) return { action: "refresh", kind: "first", reason: "first-search" };

  const age = now - cached.searchedAt;

  if (cached.status === "ERROR") {
    return age >= config.errorTtlMs
      ? { action: "refresh", kind: "first", reason: "retry-after-error" }
      : { action: "serve", reason: "error-cooldown" };
  }
  if (cached.status === "EMPTY") {
    return age >= config.emptyTtlMs
      ? { action: "refresh", kind: "first", reason: "empty-expired" }
      : { action: "serve", reason: "empty-cached" };
  }

  if (age < config.minAgeMs) return { action: "serve", reason: "fresh" };

  // El precio del producto original cambió lo suficiente (misma moneda para comparar)
  const { mainPrice, mainCurrency } = input;
  if (
    mainPrice !== null &&
    cached.mainPrice !== null &&
    cached.mainPrice > 0 &&
    mainCurrency !== null &&
    mainCurrency === cached.mainCurrency
  ) {
    const change = Math.abs(mainPrice - cached.mainPrice) / cached.mainPrice;
    if (change >= config.priceChangeThreshold) {
      return { action: "refresh", kind: "refresh", reason: "price-changed" };
    }
  }

  if (age >= config.maxAgeMs && input.recentlyViewed) {
    return { action: "refresh", kind: "refresh", reason: "stale-viewed" };
  }
  return { action: "serve", reason: "fresh" };
}
