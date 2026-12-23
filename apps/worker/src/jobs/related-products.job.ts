import type { Job } from "bullmq";
import { eq, and } from "drizzle-orm";
import { db, products, relatedOffers, users, wishlistItems } from "@finwish/database";
import { offersSummaryKey, type RelatedProductsJobData } from "@finwish/shared-types";
import { env } from "../config/env";
import { redis } from "../config/redis-client";
import { SearchBudget } from "../offers/budget";
import { DbSearchCache } from "../offers/db-store";
import { loadRates, makeConvert } from "../offers/fx";
import { OfferSearchService } from "../offers/offer-search.service";
import { computeRelatedOffers } from "../offers/related";
import { refreshGoogleProducts } from "../offers/refresh-google-products";
import { RedisCounters, RedisLocks, RedisSearchCache } from "../offers/redis-stores";
import { buildProviderSlots } from "../offers/slots";
import { TwoLayerCache } from "../offers/stores";

// Se crean una sola vez: comparten conexión y contadores de presupuesto.
const service = new OfferSearchService({
  cache: new TwoLayerCache(new RedisSearchCache(redis), new DbSearchCache()),
  locks: new RedisLocks(redis),
  timeoutMs: env.OFFERS_PROVIDER_TIMEOUT_MS,
});
/** El resumen dura lo mismo que un resultado vacío en la caché (3 días). */
const SUMMARY_TTL_SECONDS = 3 * 24 * 3600;
const slots = buildProviderSlots(new RedisCounters(redis));

/** Salida anticipada: se deja registrado el motivo (sin esto, "no pasó nada" es imposible de diagnosticar). */
function skip(productId: string, reason: string) {
  console.log(`[related] omitido ${productId}: ${reason}`);
  return { skipped: reason };
}

/**
 * Busca ofertas más baratas para un producto ya scrapeado y guarda el resultado final
 * (related_offers) por país. Los países salen de los usuarios que lo tienen en su wishlist,
 * limitados a OFFERS_COUNTRIES para no gastar cuota de proveedores en mercados sin usuarios de prueba.
 */
export async function processRelatedProducts(job: Job<RelatedProductsJobData>) {
  console.log(`[related] recibido ${job.data.productId}`);
  if (slots.length === 0) return skip(job.data.productId, "sin proveedores configurados");

  const [product] = await db.select().from(products).where(eq(products.id, job.data.productId));
  if (
    !product ||
    product.scrapeStatus !== "COMPLETED" ||
    !product.title ||
    product.currentPrice === null ||
    !product.currency
  ) {
    return skip(job.data.productId, "producto sin datos suficientes");
  }
  const price = Number(product.currentPrice);
  if (!Number.isFinite(price) || price <= 0) return skip(job.data.productId, "precio inválido");

  const rows = await db
    .selectDistinct({ country: users.countryCode })
    .from(wishlistItems)
    .innerJoin(users, eq(users.id, wishlistItems.userId))
    .where(eq(wishlistItems.productId, product.id));
  const countries = rows.map((r) => r.country.toUpperCase()).filter((c) => env.OFFERS_COUNTRIES.includes(c));
  if (countries.length === 0) return skip(job.data.productId, "sin usuarios en países habilitados");

  const outcomes = await computeRelatedOffers({
    product: {
      title: product.title,
      url: product.url,
      price,
      currency: product.currency,
      ...(product.gtin && { gtin: product.gtin }),
      ...(product.model && { model: product.model }),
    },
    countries,
    slots,
    service,
    convert: makeConvert(await loadRates(redis)),
    recentlyViewed: job.data.recentlyViewed ?? true,
  });

  // Aprovecha lo que se vio para refrescar el precio de productos guardados desde una oferta de Google Shopping
  try {
    const n = await refreshGoogleProducts(outcomes.flatMap((o) => o.offers));
    if (n > 0) console.log(`[related] precio refrescado en ${n} producto(s) guardado(s) desde Google Shopping`);
  } catch (error) {
    console.warn("[related] no se pudo refrescar productos de Google Shopping:", (error as Error).message);
  }

  const summary: Record<string, string> = {};
  for (const outcome of outcomes) {
    // Resumen para la pantalla ("encontramos N pero ninguna sirve porque…"). No es crítico: si Redis falla, se sigue.
    if (outcome.replace) {
      await redis
        .set(offersSummaryKey(product.id, outcome.country), JSON.stringify(outcome.stats), "EX", SUMMARY_TTL_SECONDS)
        .catch(() => undefined);
    }
    if (!outcome.replace) {
      summary[outcome.country] = "conservado"; // ningún proveedor respondió: no se borra lo anterior
      continue;
    }
    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .delete(relatedOffers)
        .where(and(eq(relatedOffers.productId, product.id), eq(relatedOffers.country, outcome.country)));
      if (outcome.offers.length === 0) return;
      await tx.insert(relatedOffers).values(
        outcome.offers.map((o) => ({
          productId: product.id,
          country: outcome.country,
          providerId: o.providerId,
          storeName: o.storeName.slice(0, 100),
          title: o.title.slice(0, 500),
          url: o.url,
          imageUrl: o.imageUrl ?? null,
          price: o.price.toFixed(2),
          currency: o.currency,
          priceInMain: o.priceInMainCurrency.toFixed(2),
          diffPct: o.diffPct.toFixed(4),
          match: o.match,
          computedAt: now,
        })),
      );
    });
    const exact = outcome.offers.filter((o) => o.match === "exact").length;
    summary[outcome.country] = `${outcome.offers.length} (${exact} mismo producto)`;
  }

  console.log(`[related] ${product.url} -> ${JSON.stringify(summary)}`);
  return summary;
}
