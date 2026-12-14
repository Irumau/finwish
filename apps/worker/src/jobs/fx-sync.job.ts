import { db, exchangeRates } from "@finwish/database";
import { redis } from "../config/redis-client";
import { fetchUsdRates } from "../lib/exchange-rates";

// Más que el período del cron (6 h): si una sincronización se retrasa, no hay un hueco sin tasas.
const TTL_SECONDS = 7 * 60 * 60;

/**
 * Trae las tasas del día, las deja en Redis (donde las leen la API y el worker) y guarda una lectura
 * en `exchange_rates` como historial. Si el proveedor falla, se lanza el error (BullMQ reintenta) y
 * quedan las tasas anteriores: `fx:usd:last` no tiene vencimiento.
 */
export async function processFxSync() {
  const snapshot = await fetchUsdRates();
  const json = JSON.stringify(snapshot);
  await redis.multi().set("fx:usd", json, "EX", TTL_SECONDS).set("fx:usd:last", json).exec();

  const fetchedAt = new Date(snapshot.fetchedAt);
  await db.insert(exchangeRates).values(
    Object.entries(snapshot.rates)
      .filter(([code]) => code !== "USD")
      .map(([code, rate]) => ({
        fromCurrency: "USD",
        toCurrency: code,
        rate: rate.toFixed(6),
        source: "exchangerate-api",
        fetchedAt,
      })),
  );

  console.log(`[fx-sync] tasas actualizadas (${Object.keys(snapshot.rates).length} monedas)`);
  return { currencies: Object.keys(snapshot.rates).length };
}
