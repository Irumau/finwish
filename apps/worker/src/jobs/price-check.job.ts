import { and, asc, eq, gt, inArray, notLike } from "drizzle-orm";
import { db, products, wishlistItems } from "@finwish/database";
import { env } from "../config/env";
import { urlScrapeQueue } from "../queues/url-scrape.queue";

const BATCH = 500;
const STALE_PENDING_MS = 10 * 60 * 1000;

/**
 * Cron diario: reparte la revisión de precios. NO scrapea: encola un trabajo por producto en
 * `url-scrape-queue`, con una demora al azar dentro de PRICE_CHECK_SPREAD_MINUTES para no golpear
 * una misma tienda de golpe. Solo entran los productos que están en alguna wishlist activa (SAVING).
 *  - COMPLETED: re-chequeo (no degrada nada si la tienda falla).
 *  - PENDING hace más de 10 min: el primer scraping se perdió o no se encoló; se vuelve a pedir.
 * (NEEDS_MANUAL_INPUT queda fuera: lo completa el usuario a mano.)
 */
export async function processPriceCheck() {
  const spreadMs = env.PRICE_CHECK_SPREAD_MINUTES * 60_000;
  const today = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  let lastId: string | null = null;
  let rechecks = 0;
  let retries = 0;

  for (;;) {
    const rows = await db
      .selectDistinct({ id: products.id, status: products.scrapeStatus, createdAt: products.createdAt })
      .from(products)
      .innerJoin(wishlistItems, eq(wishlistItems.productId, products.id))
      .where(
        and(
          eq(wishlistItems.status, "SAVING"),
          // Productos guardados desde una oferta de Google Shopping: su enlace es una página de Google, no de la tienda
          // (no tiene precio que leer y no corresponde pedirle páginas a Google). Su precio queda el de la oferta.
          notLike(products.url, "https://www.google.%"),
          inArray(products.scrapeStatus, ["COMPLETED", "PENDING"]),
          lastId ? gt(products.id, lastId) : undefined,
        ),
      )
      .orderBy(asc(products.id))
      .limit(BATCH);
    if (rows.length === 0) break;
    lastId = rows[rows.length - 1]!.id;

    const now = Date.now();
    const jobs = rows.flatMap((row) => {
      if (row.status === "COMPLETED") {
        rechecks++;
        return [{
          name: "scrape",
          data: { productId: row.id, recheck: true },
          // El id lleva la fecha: un fallo de ayer (que BullMQ conserva 24 h) no bloquea el de hoy.
          opts: { jobId: `recheck-${row.id}-${today}`, delay: Math.floor(Math.random() * spreadMs), priority: 10 },
        }];
      }
      if (now - (row.createdAt?.getTime() ?? 0) < STALE_PENDING_MS) return []; // recién creado: su scraping está en camino
      retries++;
      return [{
        name: "scrape",
        data: { productId: row.id },
        opts: { jobId: `retry-${row.id}-${today}`, priority: 1 },
      }];
    });
    if (jobs.length > 0) await urlScrapeQueue.addBulk(jobs);
    if (rows.length < BATCH) break;
  }

  console.log(`[price-check] ${rechecks} re-chequeos y ${retries} reintentos de productos pendientes encolados`);
  return { rechecks, retries };
}
