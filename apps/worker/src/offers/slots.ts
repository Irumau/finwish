import { env } from "../config/env";
import { BrightDataProvider } from "../providers/brightdata.provider";
import { SearchBudget, type CounterStore } from "./budget";
import type { ProviderSlot } from "./offer-search.service";
import { PAID_POLICY } from "./policy";

/**
 * Arma la lista de proveedores activos según las credenciales configuradas.
 * Los globales de pago comparten la cadena "global": el primero que responda se queda con la búsqueda.
 */
export function buildProviderSlots(counters: CounterStore): ProviderSlot[] {
  const slots: ProviderSlot[] = [];

  if (env.BRIGHTDATA_API_KEY && env.BRIGHTDATA_SERP_ZONE) {
    slots.push({
      provider: new BrightDataProvider({ apiKey: env.BRIGHTDATA_API_KEY, zone: env.BRIGHTDATA_SERP_ZONE }),
      policy: PAID_POLICY,
      chain: "global",
      // El cupo gratis (5.000/mes) es compartido con el desbloqueo de nivel 2: cada uno tiene su tope (ver env)
      budget: new SearchBudget("brightdata", counters, {
        limit: env.BRIGHTDATA_SERP_MONTHLY_LIMIT,
        window: "month",
        hourlyLimit: 1000,
        softRatio: 0.8,
      }),
    });
  }
  return slots;
}
