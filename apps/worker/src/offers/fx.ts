import type { ConvertFn } from "./rank";

/** Cuántas unidades de cada moneda equivalen a 1 USD (mismo formato que guarda la API en Redis). */
export type UsdRates = Record<string, number>;

type KeyReader = { get(key: string): Promise<string | null> };

/**
 * Lee las tasas que la API ya dejó en Redis (`fx:usd` fresca, `fx:usd:last` de respaldo).
 * Devuelve null si no hay ninguna válida: el worker NO llama al proveedor de tasas por su cuenta.
 */
export async function loadRates(client: KeyReader): Promise<UsdRates | null> {
  for (const key of ["fx:usd", "fx:usd:last"]) {
    const raw = await client.get(key);
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as { rates?: unknown };
      if (!parsed.rates || typeof parsed.rates !== "object") continue;
      const rates: UsdRates = { USD: 1 };
      for (const [code, value] of Object.entries(parsed.rates)) {
        if (typeof value === "number" && Number.isFinite(value) && value > 0) rates[code] = value;
      }
      if (Object.keys(rates).length > 1) return rates;
    } catch {
      /* JSON dañado: se prueba la siguiente clave */
    }
  }
  return null;
}

/** Función de conversión para `rankOffers`. Sin tasa para alguna moneda, devuelve null (la oferta se descarta). */
export function makeConvert(rates: UsdRates | null): ConvertFn {
  return (amount, from, to) => {
    if (from === to) return amount;
    const rateFrom = rates?.[from];
    const rateTo = rates?.[to];
    if (!rateFrom || !rateTo) return null;
    return (amount * rateTo) / rateFrom; // pasando por USD
  };
}
