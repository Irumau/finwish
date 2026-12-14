import { SUPPORTED_CURRENCIES } from "@finwish/shared-types";

/** Mismo formato que guarda la API en Redis (`fx:usd`): cuántas unidades de cada moneda equivalen a 1 USD. */
export type RatesSnapshot = {
  base: "USD";
  rates: Record<string, number>;
  fetchedAt: string; // ISO
};

/** Valida la respuesta del proveedor y deja solo las monedas soportadas. Lanza si falta alguna. */
export function parseUsdRates(data: unknown, now = new Date()): RatesSnapshot {
  const body = data as { result?: unknown; rates?: Record<string, unknown> } | null;
  if (!body || body.result !== "success") throw new Error("Respuesta inválida del proveedor de tasas");

  const rates: Record<string, number> = {};
  for (const code of SUPPORTED_CURRENCIES) {
    const rate = body.rates?.[code];
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
      throw new Error(`Falta la tasa de ${code}`);
    }
    rates[code] = rate;
  }
  return { base: "USD", rates, fetchedAt: now.toISOString() };
}

/** ExchangeRate-API, endpoint abierto (sin clave; una actualización por día; atribución obligatoria). */
export async function fetchUsdRates(fetchFn: typeof fetch = fetch): Promise<RatesSnapshot> {
  const res = await fetchFn("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`El proveedor de tasas respondió ${res.status}`);
  return parseUsdRates(await res.json());
}
