import { SUPPORTED_CURRENCIES } from "@finwish/shared-types";

/**
 * Adaptador del proveedor de tasas (patrón Adapter): todo lo que depende del
 * proveedor vive en este archivo. Cambiar de proveedor = tocar solo este archivo.
 *
 * Proveedor: ExchangeRate-API, endpoint abierto (sin API key, una actualización
 * por día, con límite de peticiones y atribución obligatoria).
 */
export type RatesSnapshot = {
  base: "USD";
  rates: Record<string, number>; // cuántas unidades de cada moneda equivalen a 1 USD
  fetchedAt: string; // ISO
};

export async function fetchUsdRates(): Promise<RatesSnapshot> {
  const res = await fetch("https://open.er-api.com/v6/latest/USD", {
    signal: AbortSignal.timeout(8000), // no esperar eternamente al proveedor
  });
  if (!res.ok) throw new Error(`El proveedor de tasas respondió ${res.status}`);

  const data = (await res.json()) as {
    result?: string;
    rates?: Record<string, unknown>;
  };
  if (data.result !== "success") {
    throw new Error("Respuesta inválida del proveedor de tasas");
  }

  // Nos quedamos solo con las monedas soportadas y validamos cada tasa
  const rates: Record<string, number> = {};
  for (const code of SUPPORTED_CURRENCIES) {
    const rate = data.rates?.[code];
    if (typeof rate !== "number" || !(rate > 0)) {
      throw new Error(`Falta la tasa de ${code}`);
    }
    rates[code] = rate;
  }

  return { base: "USD", rates, fetchedAt: new Date().toISOString() };
}
