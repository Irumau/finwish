import type { Job } from "bullmq";
import { eq } from "drizzle-orm";
import { db, products, productPriceHistory } from "@finwish/database";
import type { UrlScrapeJobData } from "@finwish/shared-types";
import { env } from "../config/env";
import { FetchError } from "../lib/safe-fetch";
import { enqueueRelatedProducts } from "../queues/related-products.queue";
import { isComplete, scrapeLevel1, type ScrapeData } from "../scrapers/level1-http.scraper";

/**
 * Procesa un trabajo de url-scrape-queue: pide la página del producto, extrae sus datos
 * y los guarda. Errores transitorios (red, 5xx, 429) se relanzan para que BullMQ reintente
 * con backoff; los permanentes (404, 403, bloqueado, no es HTML) se resuelven sin reintentar.
 * Todo fallo definitivo deja el producto en NEEDS_MANUAL_INPUT (nivel 3 del TRD).
 * Nivel 2 (Playwright) queda para más adelante.
 */
export async function processUrlScrape(job: Job<UrlScrapeJobData>) {
  const [product] = await db
    .select()
    .from(products)
    .where(eq(products.id, job.data.productId));
  if (!product) return { skipped: "producto inexistente" };

  const maxAttempts = job.opts.attempts ?? 1;
  const isLastAttempt = job.attemptsMade + 1 >= maxAttempts;

  let data: ScrapeData;
  try {
    data = await scrapeLevel1(product.url, {
      allowPrivateHosts: env.SCRAPER_ALLOW_PRIVATE_HOSTS,
    });
  } catch (error) {
    const transient = error instanceof FetchError ? error.transient : true;
    if (transient && !isLastAttempt) throw error; // BullMQ reintenta con backoff

    const reason = error instanceof Error ? error.message : String(error);
    await markNeedsManualInput(product.id, product.currentPrice !== null);
    console.warn(`[scrape] ${product.url} -> NEEDS_MANUAL_INPUT (${reason})`);
    return { status: "NEEDS_MANUAL_INPUT", reason };
  }

  const now = new Date();
  const { title, imageUrl, storeName, price, currency } = data;
  const hasPrice = price !== undefined && currency !== undefined;
  const status = isComplete(data) ? "COMPLETED" : "NEEDS_MANUAL_INPUT";

  await db
    .update(products)
    .set({
      // Solo se pisa lo que se obtuvo: un dato faltante no borra uno que ya existía
      ...(title !== undefined && { title }),
      ...(imageUrl !== undefined && { imageUrl }),
      ...(storeName !== undefined && { storeName }),
      ...(hasPrice && { currentPrice: price.toFixed(2), currency }),
      scrapeStatus: status,
      lastScrapedAt: now,
      updatedAt: now,
    })
    .where(eq(products.id, product.id));

  // Primer punto del historial de precios (el cron diario añadirá los siguientes)
  if (hasPrice) {
    await db.insert(productPriceHistory).values({
      productId: product.id,
      price: price.toFixed(2),
    });
  }

  // Con el producto resuelto se buscan ofertas más baratas. Si falla el encolado, el scrapeo
  // ya quedó guardado: solo se pierde la búsqueda de ofertas, y se lanza al volver a verlo.
  if (status === "COMPLETED") {
    try {
      await enqueueRelatedProducts(product.id);
    } catch (error) {
      console.warn("[scrape] no se pudo encolar la búsqueda de ofertas:", (error as Error).message);
    }
  }

  console.log(
    `[scrape] ${product.url} -> ${status} (${data.source}${hasPrice ? `, ${price.toFixed(2)} ${currency}` : ""})`,
  );
  return { status, source: data.source };
}

/**
 * Fallo definitivo. Si el producto ya tenía un precio válido de un scraping anterior,
 * se conserva su estado y su precio (un fallo puntual no debe borrar datos buenos).
 */
async function markNeedsManualInput(productId: string, hadPrice: boolean) {
  if (hadPrice) return;
  const now = new Date();
  await db
    .update(products)
    .set({ scrapeStatus: "NEEDS_MANUAL_INPUT", lastScrapedAt: now, updatedAt: now })
    .where(eq(products.id, productId));
}
