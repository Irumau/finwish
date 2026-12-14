import { env } from "../config/env";
import { redis } from "../config/redis-client";
import { SearchBudget } from "../offers/budget";
import { RedisCounters } from "../offers/redis-stores";
import type { Level2Slot } from "./level2";
import { PlaywrightScraper } from "./level2-playwright.scraper";
import { ScraperApiScraper } from "./level2-scraperapi.scraper";
import { BrightDataUnlockerScraper } from "./level2-unlocker.scraper";

// Orden de la cascada: primero lo gratis (Playwright), después lo de pago (con presupuesto).
export const playwrightScraper = env.LEVEL2_PLAYWRIGHT
  ? new PlaywrightScraper({ allowPrivateHosts: env.SCRAPER_ALLOW_PRIVATE_HOSTS, maxConcurrent: env.LEVEL2_MAX_CONCURRENT })
  : null;

const unlocker =
  env.BRIGHTDATA_API_KEY && env.BRIGHTDATA_UNLOCKER_ZONE
    ? new BrightDataUnlockerScraper({ apiKey: env.BRIGHTDATA_API_KEY, zone: env.BRIGHTDATA_UNLOCKER_ZONE })
    : null;

// ScraperAPI solo se usa con Amazon. Playwright (gratis) se prueba primero en todas las tiendas: Amazon lo
// bloqueó en algunas pruebas y lo dejó pasar en otras, así que el pago queda de respaldo.
export const isAmazonUrl = (url: string) => {
  try {
    return /(^|\.)amazon\.[a-z.]+$/i.test(new URL(url).hostname);
  } catch {
    return false;
  }
};

const scraperApi = env.SCRAPERAPI_KEY ? new ScraperApiScraper({ apiKey: env.SCRAPERAPI_KEY }) : null;

const allSlots: Level2Slot[] = [
  ...(playwrightScraper ? [{ scraper: playwrightScraper }] : []),
  ...(scraperApi
    ? [{
        scraper: scraperApi,
        appliesTo: isAmazonUrl, // solo Amazon: es donde rinde (5 créditos por pedido)
        budget: new SearchBudget("scraperapi", new RedisCounters(redis), {
          limit: env.SCRAPERAPI_MONTHLY_REQUESTS,
          window: "month",
          hourlyLimit: 30,
          softRatio: 0.8,
        }),
      }]
    : []),
  ...(unlocker
    ? [{
        scraper: unlocker,
        // Al pasar el 80 % del tope se pausan los re-chequeos y solo se atienden productos nuevos
        budget: new SearchBudget("brightdata-unlocker", new RedisCounters(redis), {
          limit: env.BRIGHTDATA_UNLOCKER_MONTHLY_LIMIT,
          window: "month",
          hourlyLimit: 200,
          softRatio: 0.8,
        }),
      }]
    : []),
];

/** Scrapers de nivel 2 disponibles. Sin `includePaid`, solo los gratuitos. */
export const level2Slots = (options: { includePaid: boolean }): Level2Slot[] =>
  allSlots.filter((slot) => options.includePaid || !slot.scraper.paid);

export async function closeLevel2() {
  await playwrightScraper?.close();
}
