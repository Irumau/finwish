import type { Job } from "bullmq";
import { desc, eq } from "drizzle-orm";
import { db, products, productPriceHistory, type Product } from "@finwish/database";
import type { UrlScrapeJobData } from "@finwish/shared-types";
import { trySendPriceAlerts } from "../alerts/price-alerts";
import { env } from "../config/env";
import { FetchError } from "../lib/safe-fetch";
import { enqueueRelatedProducts } from "../queues/related-products.queue";
import { scrapeCascade } from "../scrapers/cascade";
import { isComplete, scrapeLevel1, type ScrapeData } from "../scrapers/level1-http.scraper";
import { scrapeLevel2, type Need } from "../scrapers/level2";
import { level2Slots } from "../scrapers/level2-slots";
import { planPriceUpdate } from "../scrapers/price-update";

/**
 * Nivel 1 (HTTP simple) y, si la tienda nos frena o no se obtuvieron los datos, nivel 2
 * (navegador y, para productos NUEVOS, el servicio de desbloqueo de pago con su presupuesto).
 */
function scrapeWithLevels(url: string, need: Need, isLastAttempt: boolean) {
  const kind = need === "complete" ? "first" : "refresh";
  const slots = level2Slots({ includePaid: kind === "first" || env.LEVEL2_PAID_RECHECK });
  return scrapeCascade(
    url,
    { need, isLastAttempt },
    {
      level1: (u) => scrapeLevel1(u, { allowPrivateHosts: env.SCRAPER_ALLOW_PRIVATE_HOSTS }),
      level2: (u, n) => scrapeLevel2(u, slots, { need: n, kind, log: (m) => console.log(`[level2] ${m}`) }),
    },
  );
}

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

  // Revisión periódica de un producto ya resuelto: nunca lo degrada ni borra datos buenos.
  if (job.data.recheck === true && product.scrapeStatus === "COMPLETED") {
    return processRecheck(job, product);
  }

  const maxAttempts = job.opts.attempts ?? 1;
  const isLastAttempt = job.attemptsMade + 1 >= maxAttempts;

  let data: ScrapeData;
  let via = "level1";
  try {
    ({ data, via } = await scrapeWithLevels(product.url, "complete", isLastAttempt));
  } catch (error) {
    const transient = error instanceof FetchError ? error.transient : true;
    if (transient && !isLastAttempt) throw error; // BullMQ reintenta con backoff

    const reason = error instanceof Error ? error.message : String(error);
    await markNeedsManualInput(product.id, product.currentPrice !== null);
    console.warn(`[scrape] ${product.url} -> NEEDS_MANUAL_INPUT (${reason})`);
    return { status: "NEEDS_MANUAL_INPUT", reason };
  }

  const now = new Date();
  const { title, imageUrl, storeName, price, currency, gtin, model } = data;
  const hasPrice = price !== undefined && currency !== undefined;
  const status = isComplete(data) ? "COMPLETED" : "NEEDS_MANUAL_INPUT";

  await db
    .update(products)
    .set({
      // Solo se pisa lo que se obtuvo: un dato faltante no borra uno que ya existía
      ...(title !== undefined && { title }),
      ...(imageUrl !== undefined && { imageUrl }),
      ...(storeName !== undefined && { storeName }),
      ...(gtin !== undefined && { gtin }),
      ...(model !== undefined && { model }),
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
      currency,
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
    `[scrape] ${product.url} -> ${status} (${via}, ${data.source}${hasPrice ? `, ${price.toFixed(2)} ${currency}` : ""})`,
  );
  return { status, source: data.source };
}

/**
 * Re-chequeo diario (lo programa el cron `price-check`). Solo actualiza el precio si la tienda
 * lo entregó; ante cualquier fallo el producto queda exactamente como estaba.
 */
async function processRecheck(job: Job<UrlScrapeJobData>, product: Product) {
  const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);

  let data: ScrapeData;
  try {
    ({ data } = await scrapeWithLevels(product.url, "price", isLastAttempt));
  } catch (error) {
    const transient = error instanceof FetchError ? error.transient : true;
    if (transient && !isLastAttempt) throw error; // BullMQ reintenta con backoff
    const reason = error instanceof Error ? error.message : String(error);
    console.warn(`[recheck] ${product.url} sin cambios (${reason})`);
    return { status: "UNCHANGED", reason };
  }

  const { price, currency } = data;
  if (price === undefined || currency === undefined) {
    console.warn(`[recheck] ${product.url} sin cambios (la tienda no entregó precio)`);
    return { status: "UNCHANGED", reason: "sin precio" };
  }

  const [last] = await db
    .select({ price: productPriceHistory.price, recordedAt: productPriceHistory.recordedAt })
    .from(productPriceHistory)
    .where(eq(productPriceHistory.productId, product.id))
    .orderBy(desc(productPriceHistory.recordedAt))
    .limit(1);

  const now = new Date();
  const plan = planPriceUpdate({
    oldPrice: product.currentPrice === null ? null : Number(product.currentPrice),
    oldCurrency: product.currency,
    newPrice: price,
    newCurrency: currency,
    lastPoint: last ? { price: Number(last.price), recordedAt: last.recordedAt ?? new Date(0) } : null,
    now,
  });

  await db
    .update(products)
    .set({
      currentPrice: price.toFixed(2),
      currency,
      // Productos guardados antes de que se leyeran los códigos: se completan acá, sin pisar los que ya están
      gtin: product.gtin ?? data.gtin ?? null,
      model: product.model ?? data.model ?? null,
      lastScrapedAt: now,
      updatedAt: now,
    })
    .where(eq(products.id, product.id));
  if (plan.insertPoint) {
    await db.insert(productPriceHistory).values({ productId: product.id, price: price.toFixed(2), currency });
  }
  // Siempre, no solo si cambió: el usuario pudo cambiar el precio que quiere pagar
  await trySendPriceAlerts(product.id);

  // El precio cambió de verdad: se piden ofertas nuevas (la política del caché decide si se busca).
  if (plan.significantChange) {
    try {
      await enqueueRelatedProducts(product.id, false);
    } catch (error) {
      console.warn("[recheck] no se pudo encolar la búsqueda de ofertas:", (error as Error).message);
    }
  }

  console.log(
    `[recheck] ${product.url} -> ${price.toFixed(2)} ${currency}${plan.significantChange ? " (cambio ≥ 5 %)" : ""}`,
  );
  return { status: "UPDATED", significantChange: plan.significantChange };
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
